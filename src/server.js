const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { analyzeIdentifier } = require("../public/js/identifier");
const { parseReport } = require("../public/js/report-parser");
const {
  normalizeAccountServices,
  mergeHybridServices,
  normalizeOrders,
  mergeUserBalance,
  extractPhpServiceReport,
  extractDhruErrorMessage,
  isAccessDenialError,
  buildDhruParametersXml,
  resolveAvatarUrl,
  buildFallbackAvatarUrl,
} = require("../public/js/api-client");

const FIXED_HOST = "127.0.0.1";
const FIXED_PORT = 4173;
const PUBLIC_DIR = path.join(__dirname, "..", "public");
const MAX_BODY_BYTES = 256 * 1024;

const ALLOWED_SERVER_BASES = new Set([
  "https://www.gsmunlock247.com",
  "https://gsmunlock247.com",
]);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".gz": "application/octet-stream",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function publicFile(urlPath) {
  const requested = urlPath === "/" ? "index.html" : decodeURIComponent(urlPath).replace(/^\/+/, "");
  const abs = path.normalize(path.join(PUBLIC_DIR, requested));
  const relative = path.relative(PUBLIC_DIR, abs);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return abs;
}

function send(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), "application/json; charset=utf-8");
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Request payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function formatUpstreamError(err) {
  if (!err) return "Unable to reach upstream server";
  if (err.message) return err.message;
  if (Array.isArray(err.errors) && err.errors.length) {
    const details = err.errors.map((e) => (e && e.message) || (e && e.code)).filter(Boolean);
    if (details.length) return details.join("; ");
  }
  return err.code || err.name || "Unable to reach upstream server";
}

function resolveAllowedBase(rawBase) {
  const clean = String(rawBase || "https://www.gsmunlock247.com").replace(/\/+$/, "");
  if (clean === "https://gsmunlock247.com") return "https://www.gsmunlock247.com";
  return ALLOWED_SERVER_BASES.has(clean) ? clean : "https://www.gsmunlock247.com";
}

/** Merge exact decimal + overdue balance from /api/balance into a user object when php_api_key is active. */
async function enrichUserBalance(remote, base, user) {
  if (!user || typeof user !== "object" || !user.api_key) return user;
  try {
    const balResp = await remote(`${base}/api/balance`, {
      method: "POST",
      body: { key: String(user.api_key).trim(), accountinfo: "balance" },
    });
    if (balResp && balResp.data && balResp.data.success) {
      return mergeUserBalance(user, balResp.data);
    }
  } catch (e) {}
  return user;
}

/** Fetch fresh desktop/me payload with precision balance merge. */
async function fetchFreshUser(remote, base, token) {
  const meResp = await remote(`${base}/api/desktop/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Cache-Control": "no-store",
    },
  });
  if (meResp && meResp.data && meResp.data.success && meResp.data.user) {
    meResp.data = Object.assign({}, meResp.data, {
      user: await enrichUserBalance(remote, base, meResp.data.user),
    });
  }
  return meResp;
}

function requestRemoteJson(targetUrl, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === "https:" ? https : http;
    const payload = options.body !== undefined ? JSON.stringify(options.body) : null;
    const headers = {
      Accept: "application/json",
      "User-Agent": "iUnlock-Service-App/2.0",
      ...(options.headers || {}),
    };
    if (payload !== null) {
      headers["Content-Type"] = "application/json; charset=utf-8";
      headers["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = transport.request(
      parsed,
      { method: options.method || "GET", headers },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          try {
            const json = JSON.parse(text);
            resolve({ status: res.statusCode || 200, data: json });
          } catch (e) {
            resolve({
              status: res.statusCode || 502,
              data: { success: false, message: text.slice(0, 200) || "Upstream non-JSON response" },
            });
          }
        });
      }
    );
    req.on("error", reject);
    const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 20000;
    req.setTimeout(timeoutMs, () => req.destroy(new Error("Upstream request timed out")));
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function handleApi(req, res, url, remote = requestRemoteJson) {
  if (url.pathname === "/api/identifier/analyze" && req.method === "POST") {
    const body = await readJsonBody(req);
    const analysis = analyzeIdentifier(body.identifier || "");
    sendJson(res, 200, { ok: true, analysis });
    return true;
  }

  if (url.pathname === "/api/parse-report" && req.method === "POST") {
    const body = await readJsonBody(req);
    const parsed = parseReport(body.report || "", {
      service: body.service || "",
      identifier: body.identifier || "",
    });
    sendJson(res, 200, { ok: parsed.ok, parsed });
    return true;
  }

  if (url.pathname === "/api/account/login" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const resp = await remote(`${base}/api/desktop/login`, {
      method: "POST",
      body: {
        username: String(body.username || "").trim(),
        password: String(body.password || ""),
        device_name: "iUnlock Service",
      },
    });
    if (resp.data && resp.data.success && resp.data.user) {
      resp.data = Object.assign({}, resp.data, {
        user: await enrichUserBalance(remote, base, resp.data.user),
      });
    }
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/otp" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const resp = await remote(`${base}/api/desktop/login/otp`, {
      method: "POST",
      body: {
        pending_token: String(body.pending_token || ""),
        otp_code: String(body.otp_code || "").trim(),
        device_name: "iUnlock Service",
      },
    });
    if (resp.data && resp.data.success && resp.data.user) {
      resp.data = Object.assign({}, resp.data, {
        user: await enrichUserBalance(remote, base, resp.data.user),
      });
    }
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/register/request" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const resp = await remote(`${base}/api/desktop/register/request`, {
      method: "POST",
      body: {
        username: String(body.username || "").trim(),
        email: String(body.email || "").trim(),
        password: String(body.password || ""),
        currency: String(body.currency || "USD").trim().toUpperCase(),
      },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/register/verify" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const resp = await remote(`${base}/api/desktop/register/verify`, {
      method: "POST",
      body: {
        email: String(body.email || "").trim(),
        otp: String(body.otp || "").trim(),
        device_name: "iUnlock Service",
      },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/logout" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (token) {
      await remote(`${base}/api/desktop/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);
    }
    sendJson(res, 200, { success: true });
    return true;
  }

  if (url.pathname === "/api/account/me" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const resp = await fetchFreshUser(remote, base, token);
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/services" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    const apiKey = String(body.apiKey || "").trim();
    const effDhruKey = String(body.dhruKey || apiKey || "").trim();
    const username = String(body.username || "").trim();
    if (!token && !apiKey && !(effDhruKey && username)) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }

    const [desktopResp, getlistResp, dhruResp] = await Promise.all([
      token
        ? remote(`${base}/api/desktop/services`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null)
        : Promise.resolve(null),
      apiKey
        ? remote(`${base}/api/servicelist`, {
            method: "POST",
            body: { key: apiKey, accountinfo: "servicelist" },
          }).catch(() => null)
        : Promise.resolve(null),
      effDhruKey && username
        ? remote(`${base}/api/dhru`, {
            method: "POST",
            body: {
              username,
              apiaccesskey: effDhruKey,
              action: "imeiservicelist",
              requestformat: "JSON",
            },
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const desktopOk = Boolean(desktopResp && desktopResp.data && desktopResp.data.success);
    const phpRaw =
      getlistResp && getlistResp.data && getlistResp.data.success
        ? getlistResp.data.object || getlistResp.data.data || null
        : null;
    const phpOk = Boolean(phpRaw && (Array.isArray(phpRaw) ? phpRaw.length > 0 : Object.keys(phpRaw).length > 0));
    const dhruList =
      dhruResp &&
      dhruResp.data &&
      Array.isArray(dhruResp.data.SUCCESS) &&
      dhruResp.data.SUCCESS[0] &&
      dhruResp.data.SUCCESS[0].LIST;
    const dhruOk = Boolean(
      dhruList && (Array.isArray(dhruList) ? dhruList.length > 0 : Object.keys(dhruList).length > 0)
    );

    if (!desktopOk && !phpOk && !dhruOk) {
      const errResp = desktopResp || getlistResp || dhruResp;
      sendJson(
        res,
        errResp && errResp.status >= 400 ? errResp.status : 400,
        (errResp && errResp.data) || { success: false, message: "Failed to load services" },
      );
      return true;
    }

    const desktopRaw = desktopOk ? desktopResp.data.data || desktopResp.data.object || [] : [];
    const normalized = mergeHybridServices({
      phpRaw: phpOk ? phpRaw : null,
      dhruRaw: dhruOk ? dhruResp.data : null,
      desktopRaw,
      desktopOk,
    });
    if (!desktopOk && !normalized.flat.length) {
      const failedResp = [desktopResp, getlistResp, dhruResp].find((r) => r && r.status >= 400);
      if (failedResp) {
        sendJson(
          res,
          failedResp.status,
          failedResp.data || { success: false, message: "Failed to load services" },
        );
        return true;
      }
    }
    const source =
      phpOk && dhruOk
        ? "php+dhru"
        : desktopOk && phpOk
          ? "desktop+getlist"
          : phpOk
            ? "getlist"
            : dhruOk
              ? "dhru"
              : "desktop";

    sendJson(res, 200, {
      success: true,
      source,
      count: normalized.flat.length,
      services: normalized.flat,
      groups: normalized.groups,
    });
    return true;
  }

  if (url.pathname === "/api/account/orders" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const resp = await remote(`${base}/api/desktop/orders`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.data || !resp.data.success || !Array.isArray(resp.data.data)) {
      sendJson(res, resp.status >= 400 ? resp.status : 502, resp.data || { success: false, message: "Unable to read orders" });
      return true;
    }
    const orders = normalizeOrders(resp.data.data);
    sendJson(res, 200, { success: true, orders });
    return true;
  }

  if (url.pathname === "/api/check" && req.method === "POST") {
    const body = await readJsonBody(req);
    const token = String(body.token || "").trim();
    const phpKey = String(body.apiKey || "").trim();
    const dhruKey = String(body.dhruKey || phpKey || "").trim();
    const username = String(body.username || "").trim();
    const apiSource = String(body.apiSource || "").toLowerCase();

    if (!token && !(apiSource === "php" && phpKey) && !(apiSource === "dhru" && dhruKey && username)) {
      sendJson(res, 401, {
        ok: false,
        requireAuth: true,
        error: "Please sign in with your GsmUnlock247 account before running a check.",
      });
      return true;
    }

    const analysis = analyzeIdentifier(body.identifier || "");
    const hasCustomInputs = body.customInputs && typeof body.customInputs === "object" && Object.keys(body.customInputs).length > 0;
    const isRent = Boolean(body.isRent);
    const qntNum = Number(body.qnt || (body.customInputs && body.customInputs.QNT) || 0);
    if (!analysis.valid && !hasCustomInputs && !isRent && qntNum <= 0) {
      sendJson(res, 400, {
        ok: false,
        error: analysis.error,
        analysis,
      });
      return true;
    }

    const serviceId = Number(body.serviceId || 0);
    if (!serviceId) {
      sendJson(res, 400, { ok: false, error: "Please select a check service." });
      return true;
    }
    const base = resolveAllowedBase(body.serverBase);
    const identifier = analysis.normalized || String(body.identifier || "").trim() || (isRent ? "1" : "");

    let executedApiSource = apiSource || "desktop";
    let orderId = null;
    let statusText = "In Process";
    let rawReport = "";
    let serverPrice = null;
    let messageText = "";
    let usedDesktopFallback = false;

    if (apiSource === "php" && phpKey) {
      const phpBody = Object.assign(
        {
          key: phpKey,
          service: String(body.phpServiceCode || serviceId),
          imei: identifier,
        },
        hasCustomInputs ? body.customInputs : {},
      );
      const phpResp = await remote(`${base}/api/service`, {
        method: "POST",
        body: phpBody,
      }).catch(() => null);

      const phpData = (phpResp && phpResp.data) || {};
      const phpOk = Boolean(phpData.success === true || phpData.status === true);
      const phpErr = String(phpData.error || phpData.message || "").trim();

      if (phpOk) {
        executedApiSource = "php";
        orderId = Number(phpData.order_id || phpData.id || 0) || null;
        rawReport = extractPhpServiceReport(phpData);
        statusText = rawReport ? "Completed" : String(phpData.status_text || "Completed");
      } else if (token && (!phpResp || isAccessDenialError(phpErr))) {
        usedDesktopFallback = true;
      } else {
        sendJson(res, 400, {
          ok: false,
          mode: "live",
          error: phpErr || "Check failed via PHP API",
          analysis,
        });
        return true;
      }
    } else if (apiSource === "dhru" && dhruKey && username) {
      const dhruTargetId = Number(body.dhruServiceId || serviceId);
      const xmlParams = buildDhruParametersXml({
        serviceId: dhruTargetId,
        imei: identifier,
        qnt: qntNum,
        customInputs: body.customInputs,
      });
      const dhruResp = await remote(`${base}/api/dhru`, {
        method: "POST",
        body: {
          username,
          apiaccesskey: dhruKey,
          action: "placeimeiorder",
          requestformat: "JSON",
          parameters: xmlParams,
        },
      }).catch(() => null);

      const dhruData = (dhruResp && dhruResp.data) || {};
      const succRow = Array.isArray(dhruData.SUCCESS) ? dhruData.SUCCESS[0] : null;
      const dhruErr = extractDhruErrorMessage(dhruData);

      if (succRow && (succRow.REFERENCEID || succRow.MESSAGE)) {
        executedApiSource = "dhru";
        const refNum = Number(succRow.REFERENCEID || 0);
        orderId = Number.isFinite(refNum) && refNum > 0 ? refNum : succRow.REFERENCEID || null;
        statusText = "In Process";
        messageText = String(succRow.MESSAGE || "Order received");
      } else if (token && (!dhruResp || isAccessDenialError(dhruErr))) {
        usedDesktopFallback = true;
      } else {
        sendJson(res, 400, {
          ok: false,
          mode: "live",
          error: dhruErr || "Server/Remote order failed via DHRU API",
          analysis,
        });
        return true;
      }
    } else {
      usedDesktopFallback = true;
    }

    if (usedDesktopFallback) {
      if (!token) {
        sendJson(res, 401, {
          ok: false,
          requireAuth: true,
          error: "Please sign in with your GsmUnlock247 account before running a check.",
        });
        return true;
      }
      const orderPayload = {
        service_id: Number(body.desktopServiceId || serviceId),
        imei: identifier,
      };
      if (hasCustomInputs) {
        orderPayload.custom_inputs = body.customInputs;
      }

      const resp = await remote(`${base}/api/desktop/order`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: orderPayload,
      });

      if (!resp.data || !resp.data.success) {
        sendJson(res, resp.status >= 400 ? resp.status : 400, {
          ok: false,
          mode: "live",
          error: (resp.data && (resp.data.message || resp.data.error)) || "Order failed on GsmUnlock247",
          analysis,
        });
        return true;
      }
      executedApiSource = apiSource || "desktop";
      orderId = resp.data.order_id || resp.data.id || null;
      statusText = resp.data.status || "In Process";
      rawReport = String(resp.data.service_comments || resp.data.result || "").trim();
      if (resp.data.price !== undefined && resp.data.price !== null && Number.isFinite(Number(resp.data.price))) {
        serverPrice = Number(resp.data.price);
      }
      messageText = resp.data.message || "";
    }

    // Refresh live balance right after order creation so client reflects deducted credit immediately.
    let updatedUser = null;
    if (token) {
      try {
        const meResp = await fetchFreshUser(remote, base, token);
        if (meResp && meResp.data && meResp.data.success && meResp.data.user) {
          updatedUser = meResp.data.user;
        }
      } catch (e) {}
    }

    const parsed = rawReport
      ? parseReport(rawReport, {
          service: body.serviceName || "",
          identifier,
        })
      : null;

    let chargedPrice = body.servicePrice !== undefined ? Number(body.servicePrice) : null;
    if (serverPrice !== null) {
      chargedPrice = serverPrice;
    } else if (
      body.beforeBalance !== undefined &&
      body.beforeBalance !== null &&
      updatedUser &&
      Number.isFinite(Number(updatedUser.balance))
    ) {
      const diff = Number(body.beforeBalance) - Number(updatedUser.balance);
      if (Number.isFinite(diff) && diff >= 0) {
        chargedPrice = Math.round(diff * 10000) / 10000;
      }
    }

    sendJson(res, 200, {
      ok: true,
      mode: "live",
      apiSource: executedApiSource,
      orderId,
      status: statusText,
      chargedPrice,
      rawReport,
      parsed,
      analysis,
      user: updatedUser,
      message: messageText,
    });
    return true;
  }

  if (url.pathname === "/api/orders/poll" && req.method === "POST") {
    const body = await readJsonBody(req);
    const token = String(body.token || "").trim();
    const orderId = Number(body.orderId || 0);
    const apiSource = String(body.apiSource || "").toLowerCase();
    const effDhruKey = String(body.dhruKey || body.apiKey || "").trim();
    const username = String(body.username || "").trim();
    const base = resolveAllowedBase(body.serverBase);

    if (!orderId || (!token && !(apiSource === "dhru" && effDhruKey && username))) {
      sendJson(res, 400, { ok: false, error: "Missing token or orderId" });
      return true;
    }

    if (apiSource === "dhru" && effDhruKey && username) {
      const [dhruResp, meResp] = await Promise.all([
        remote(`${base}/api/dhru`, {
          method: "POST",
          body: {
            username,
            apiaccesskey: effDhruKey,
            action: "getimeiorder",
            requestformat: "JSON",
            parameters: buildDhruParametersXml({ serviceId: orderId }),
          },
        }).catch(() => null),
        token ? fetchFreshUser(remote, base, token).catch(() => null) : Promise.resolve(null),
      ]);
      const succRow = dhruResp && dhruResp.data && Array.isArray(dhruResp.data.SUCCESS) ? dhruResp.data.SUCCESS[0] : null;
      if (succRow) {
        const stCode = Number(succRow.STATUS);
        const status = stCode === 4 ? "Completed" : stCode === 3 ? "Rejected" : "In Process";
        const rawReport =
          stCode === 4 || stCode === 3
            ? String(
                succRow.CODE ||
                  succRow.COMMENT ||
                  succRow.MESSAGE ||
                  (stCode === 3 ? "Order Rejected (Refunded)" : ""),
              ).trim()
            : "";
        const parsed = rawReport ? parseReport(rawReport, {}) : null;
        sendJson(res, 200, {
          ok: true,
          orderId,
          status,
          rawReport,
          parsed,
          user: meResp && meResp.data && meResp.data.success ? meResp.data.user : null,
        });
        return true;
      }
    }

    const [resp, meResp] = await Promise.all([
      remote(`${base}/api/desktop/orders`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, "Cache-Control": "no-store" },
      }),
      fetchFreshUser(remote, base, token).catch(() => null),
    ]);
    if (!resp.data || !resp.data.success || !Array.isArray(resp.data.data)) {
      sendJson(res, 502, { ok: false, error: "Unable to read orders" });
      return true;
    }
    const found = resp.data.data.find((o) => Number(o.order_id || o.id) === orderId);
    if (!found) {
      sendJson(res, 404, { ok: false, error: "Order not found" });
      return true;
    }
    const rawReport = String(found.result || found.comments || "").trim();
    const parsed = rawReport
      ? parseReport(rawReport, {
          service: found.service_name || "",
          identifier: found.imei || found.input || "",
        })
      : null;
    sendJson(res, 200, {
      ok: true,
      orderId,
      status: found.status || "Pending",
      price: found.price !== undefined ? Number(found.price) : null,
      rawReport,
      parsed,
      user: meResp && meResp.data && meResp.data.success ? meResp.data.user : null,
    });
    return true;
  }

  if (url.pathname === "/api/account/biometric/challenge" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const resp = await remote(`${base}/api/desktop/biometric/challenge`, {
      method: "POST",
      body: {
        username: String(body.username || "").trim(),
        credential_id: String(body.credentialId || "").trim() || undefined,
      },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/biometric/register" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const resp = await remote(`${base}/api/desktop/biometric/register`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: {
        credential_id: String(body.credentialId || ""),
        public_key: String(body.publicKey || ""),
        device_name: String(body.deviceName || "iUnlock Service iPhone"),
      },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/biometric/verify" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const resp = await remote(`${base}/api/desktop/biometric/verify`, {
      method: "POST",
      body: {
        challenge_id: String(body.challengeId || ""),
        credential_id: String(body.credentialId || ""),
        signature: String(body.signature || ""),
        authenticator_data: String(body.authenticatorData || ""),
        client_data_json: String(body.clientDataJson || ""),
        device_name: String(body.deviceName || "iUnlock Service iPhone"),
      },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/biometric/revoke" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const resp = await remote(`${base}/api/desktop/biometric/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: { credential_id: String(body.credentialId || "") },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/account/avatar" && (req.method === "POST" || req.method === "GET")) {
    const body = req.method === "POST" ? await readJsonBody(req) : {};
    const base = resolveAllowedBase(body.serverBase || url.searchParams.get("serverBase"));
    const token = String(body.token || "").trim();
    const ident = String(body.identifier || url.searchParams.get("identifier") || body.username || body.email || "").trim();
    const email = String(body.email || url.searchParams.get("email") || "").trim();
    const username = String(body.username || url.searchParams.get("username") || "").trim();
    const name = String(body.name || "").trim();

    if (!ident) {
      sendJson(res, 400, { success: false, message: "Missing identifier" });
      return true;
    }

    const qs = `identifier=${encodeURIComponent(ident)}`;
    try {
      const deskResp = await remote(`${base}/api/desktop/avatar?${qs}`, {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (deskResp && deskResp.status < 400 && deskResp.data && deskResp.data.success && deskResp.data.avatar_url) {
        sendJson(res, 200, {
          success: true,
          avatar_url: resolveAvatarUrl(base, deskResp.data.avatar_url),
          source: "desktop-api",
        });
        return true;
      }
    } catch (e) {}

    try {
      const webResp = await remote(`${base}/auth/avatar?${qs}`, {
        method: "GET",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
      if (webResp && webResp.status < 400 && webResp.data && webResp.data.success && webResp.data.avatar_url) {
        sendJson(res, 200, {
          success: true,
          avatar_url: resolveAvatarUrl(base, webResp.data.avatar_url),
          source: "auth-avatar",
        });
        return true;
      }
    } catch (e) {}

    const fallbackUrl = buildFallbackAvatarUrl(base, { email, username: username || ident, name });
    sendJson(res, fallbackUrl ? 200 : 404, {
      success: Boolean(fallbackUrl),
      avatar_url: fallbackUrl,
      fallback: true,
      source: email ? "gravatar" : "ui-avatars",
    });
    return true;
  }

  if (url.pathname === "/api/account/delete" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const resp = await remote(`${base}/api/desktop/account/delete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: {
        password: String(body.password || ""),
        current_password: String(body.password || ""),
        username: String(body.username || ""),
        confirm: body.confirm !== false,
      },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/deposit/gateways" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const resp = await remote(`${base}/api/desktop/gateways`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/deposit/create" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const amount = Number(body.amount);
    const gateway = String(body.gateway || "").trim();
    if (!Number.isFinite(amount) || amount <= 0 || !gateway) {
      sendJson(res, 400, { success: false, message: "Valid USD amount and payment gateway are required" });
      return true;
    }
    const resp = await remote(`${base}/api/desktop/deposit/create`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: { amount, gateway },
    });
    const safeData =
      resp.data && typeof resp.data === "object" && !Array.isArray(resp.data)
        ? Object.assign({}, resp.data)
        : resp.data;
    if (safeData && typeof safeData === "object") {
      delete safeData.redirect_url;
    }
    sendJson(res, resp.status >= 400 ? resp.status : 200, safeData);
    return true;
  }

  if (url.pathname === "/api/deposit/status" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const invoiceId = String(body.invoiceId || body.id || "").trim();
    if (!invoiceId) {
      sendJson(res, 400, { success: false, message: "Missing invoice ID" });
      return true;
    }
    const resp = await remote(`${base}/api/desktop/deposit/status/${encodeURIComponent(invoiceId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data);
    return true;
  }

  if (url.pathname === "/api/deposit/stream" && req.method === "POST") {
    const body = await readJsonBody(req);
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    if (!token) {
      sendJson(res, 401, { success: false, message: "Missing session token" });
      return true;
    }
    const invoiceId = String(body.invoiceId || body.id || "").trim();
    if (!invoiceId) {
      sendJson(res, 400, { success: false, message: "Missing invoice ID" });
      return true;
    }
    const targetUrl = `${base}/api/desktop/deposit/stream/${encodeURIComponent(invoiceId)}`;
    if (remote !== requestRemoteJson) {
      const resp = await remote(targetUrl, { headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" } });
      if (!resp || resp.status >= 400) {
        sendJson(res, (resp && resp.status) || 404, (resp && resp.data) || { success: false });
        return true;
      }
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" });
      const ev = resp.data && resp.data.paid ? "deposit_paid" : "ping";
      res.end(`event: ${ev}\ndata: ${JSON.stringify(resp.data || {})}\n\n`);
      return true;
    }

    await new Promise((resolve) => {
      const parsed = new URL(targetUrl);
      const transport = parsed.protocol === "https:" ? https : http;
      const upstreamReq = transport.request(
        parsed,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
            "User-Agent": "iUnlock-Service-App/2.0",
          },
        },
        (upstreamRes) => {
          const code = upstreamRes.statusCode || 200;
          if (code >= 400) {
            const chunks = [];
            upstreamRes.on("data", (c) => chunks.push(c));
            upstreamRes.on("end", () => {
              send(res, code, Buffer.concat(chunks).toString("utf8") || '{"success":false}', "application/json; charset=utf-8");
              resolve();
            });
            return;
          }
          res.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-store",
            Connection: "keep-alive",
          });
          upstreamRes.on("data", (chunk) => {
            if (!res.writableEnded) res.write(chunk);
          });
          upstreamRes.on("end", () => {
            if (!res.writableEnded) res.end();
            resolve();
          });
        }
      );
      upstreamReq.on("error", () => {
        if (!res.headersSent) sendJson(res, 502, { success: false, message: "Deposit stream unavailable" });
        else if (!res.writableEnded) res.end();
        resolve();
      });
      req.on("close", () => {
        upstreamReq.destroy();
        resolve();
      });
      upstreamReq.setTimeout(30000, () => {
        upstreamReq.destroy();
        if (!res.writableEnded) res.end();
        resolve();
      });
      upstreamReq.end();
    });
    return true;
  }

  if (url.pathname === "/api/account/notifications" && (req.method === "POST" || req.method === "GET")) {
    const body = req.method === "POST" ? await readJsonBody(req) : {};
    const base = resolveAllowedBase(body.serverBase);
    const token = String(body.token || "").trim();
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    const resp = await remote(`${base}/api/desktop/notifications`, {
      method: "GET",
      headers,
    });
    sendJson(res, resp.status >= 400 ? resp.status : 200, resp.data || { success: false, data: [] });
    return true;
  }

  return false;
}

function createAppServer(options = {}) {
  const remote = options.remoteRequest || requestRemoteJson;
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname.startsWith("/api/")) {
      try {
        const handled = await handleApi(req, res, url, remote);
        if (!handled) {
          sendJson(res, 404, { ok: false, error: "Endpoint not found" });
        }
      } catch (err) {
        const msg = formatUpstreamError(err);
        sendJson(res, 502, {
          success: false,
          ok: false,
          message: msg,
          error: msg,
        });
      }
      return;
    }

    const file = publicFile(url.pathname);
    if (!file) {
      send(res, 403, "Forbidden", "text/plain; charset=utf-8");
      return;
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        send(res, 404, "Not found", "text/plain; charset=utf-8");
        return;
      }
      send(res, 200, buf, TYPES[path.extname(file)] || "application/octet-stream");
    });
  });
}

if (require.main === module) {
  const server = createAppServer();
  server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
      console.error(`Port ${FIXED_PORT} on ${FIXED_HOST} is already in use. Fixed URL: http://${FIXED_HOST}:${FIXED_PORT}/`);
      process.exit(1);
    }
    throw err;
  });
  server.listen(FIXED_PORT, FIXED_HOST, () => {
    console.log(`iUnlock Service  http://${FIXED_HOST}:${FIXED_PORT}/`);
  });
}

module.exports = {
  FIXED_HOST,
  FIXED_PORT,
  createAppServer,
  resolveAllowedBase,
  normalizeAccountServices,
};
