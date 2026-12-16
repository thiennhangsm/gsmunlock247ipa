(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./identifier"), require("./report-parser"));
  } else {
    root.IUnlockApi = factory(root.IUnlockIdentifier, root.IUnlockReportParser);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (idMod, parserMod) {
  const PRODUCTION_BASE = "https://www.gsmunlock247.com";

  function normalizeBase(serverBase) {
    const clean = String(serverBase || "").trim().replace(/\/+$/, "");
    if (!clean) return PRODUCTION_BASE;
    if (clean === PRODUCTION_BASE || clean.startsWith("https://www.gsmunlock247.com") || clean.startsWith("https://gsmunlock247.com")) {
      return PRODUCTION_BASE;
    }
    return PRODUCTION_BASE;
  }

  function isNativeCapacitor() {
    if (typeof window === "undefined") return false;
    const cap = window.Capacitor;
    if (cap && typeof cap.isNativePlatform === "function") {
      return Boolean(cap.isNativePlatform());
    }
    const proto = window.location && window.location.protocol;
    return proto === "capacitor:" || proto === "file:";
  }

  function shouldUseLocalProxy() {
    if (typeof window === "undefined") return false;
    if (isNativeCapacitor()) return false;
    const host = window.location && window.location.hostname;
    const proto = window.location && window.location.protocol;
    return (host === "127.0.0.1" || host === "localhost") && (proto === "http:" || proto === "https:");
  }

  function formatExactPriceText(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return "0.00";
    const r4 = Math.round(num * 10000) / 10000;
    const r2 = Math.round(r4 * 100) / 100;
    if (Math.abs(r4 - r2) <= 0.00005) return r2.toFixed(2);
    return Number(r4.toFixed(4)).toString();
  }

  function buildGetlistPriceLookup(getlistRaw) {
    const byIdName = new Map();
    const byUniqueName = new Map();
    const nameCounts = new Map();
    const rows = Array.isArray(getlistRaw)
      ? getlistRaw
      : getlistRaw && typeof getlistRaw === "object"
        ? Object.values(getlistRaw)
        : [];
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const nameNorm = String(row.name || row.title || "").trim().toLowerCase().replace(/\s+/g, " ");
      const id = Number(row.service_id || row.id || row.service || 0);
      const isRented = Boolean(row.is_rented);
      const priceNum = isRented ? 0 : Number(row.price ?? NaN);
      if (!Number.isFinite(priceNum) || !nameNorm) continue;
      const entry = { price: Math.max(0, priceNum), isRented };
      if (id) byIdName.set(`${id}::${nameNorm}`, entry);
      nameCounts.set(nameNorm, (nameCounts.get(nameNorm) || 0) + 1);
      byUniqueName.set(nameNorm, entry);
    }
    for (const [k, count] of nameCounts.entries()) {
      if (count > 1) byUniqueName.delete(k);
    }
    return { byIdName, byUniqueName };
  }

  function stripBasicHtml(raw) {
    return String(raw || "")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function prettifyFieldKey(key) {
    const clean = String(key || "")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ")
      .trim();
    if (!clean) return "";
    if (/^(imei|imei2|sn|fmi|mdm|udid|ecid|meid|mpn|gsx)$/i.test(clean)) {
      return clean.toUpperCase();
    }
    return clean.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  }

  function extractPhpServiceReport(data) {
    if (!data || typeof data !== "object") return "";
    if (typeof data.response === "string" && data.response.trim()) return data.response.trim();
    if (typeof data.result === "string" && data.result.trim()) return data.result.trim();
    if (data.object && typeof data.object === "object") {
      const lines = [];
      for (const [k, v] of Object.entries(data.object)) {
        if (v === null || v === undefined || v === "") continue;
        const val = typeof v === "object" ? JSON.stringify(v) : String(v);
        lines.push(`${prettifyFieldKey(k)}: ${val}`);
      }
      if (lines.length) return lines.join("\n");
    }
    if (typeof data.comments === "string" && data.comments.trim()) return data.comments.trim();
    return "";
  }

  function extractDhruErrorMessage(data) {
    if (!data || typeof data !== "object") return "";
    if (Array.isArray(data.ERROR) && data.ERROR.length) {
      const first = data.ERROR[0];
      if (first && typeof first === "object") {
        return String(first.MESSAGE || first.FULL_DESCRIPTION || "DHRU API error").trim();
      }
      return String(first || "DHRU API error").trim();
    }
    if (typeof data.error === "string" && data.error.trim()) return data.error.trim();
    if (data.status === false && data.message) return String(data.message).trim();
    return "";
  }

  function isAccessDenialError(msg) {
    return /access denied|unauthorized|blocked by ip|ip guard|authentication failed|wrong username|api key|apiaccesskey|not allowed|ip.*not|whitelist|disabled/i.test(
      String(msg || "")
    );
  }

  function escapeXml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function encodeBase64Utf8(str) {
    if (typeof Buffer !== "undefined") {
      return Buffer.from(String(str), "utf8").toString("base64");
    }
    return btoa(unescape(encodeURIComponent(String(str))));
  }

  function buildDhruParametersXml({ serviceId, imei, qnt, customInputs }) {
    const tags = [`<ID>${escapeXml(String(serviceId || ""))}</ID>`];
    const cleanImei = String(imei || "").trim();
    if (cleanImei) {
      tags.push(`<IMEI>${escapeXml(cleanImei)}</IMEI>`);
    }
    const cleanQnt = Number(qnt || 0);
    if (Number.isFinite(cleanQnt) && cleanQnt > 0) {
      tags.push(`<QNT>${Math.max(1, Math.floor(cleanQnt))}</QNT>`);
    }
    if (customInputs && typeof customInputs === "object") {
      const cleanCf = {};
      for (const [k, v] of Object.entries(customInputs)) {
        const lower = String(k || "").trim().toLowerCase();
        if (!lower || lower === "qnt" || v === undefined || v === null || v === "") continue;
        cleanCf[k] = v;
      }
      if (Object.keys(cleanCf).length > 0) {
        tags.push(`<CUSTOMFIELD>${encodeBase64Utf8(JSON.stringify(cleanCf))}</CUSTOMFIELD>`);
      }
    }
    return `<PARAMETERS>${tags.join("")}</PARAMETERS>`;
  }

  function normalizeInputListItem(inp, serviceType) {
    if (!inp || typeof inp !== "object") return null;
    const name = String(inp.name || inp.title || inp.fieldname || "").trim();
    if (!name) return null;
    const rawType = String(inp.type || inp.input_type || inp.fieldtype || "text").trim().toLowerCase();
    const mappedType =
      rawType === "dropdown" || rawType === "select"
        ? "select"
        : rawType === "password"
          ? "password"
          : rawType === "email"
            ? "email"
            : rawType === "number" || rawType === "numeric" || rawType === "qty"
              ? "number"
              : "text";
    const opts = Array.isArray(inp.options)
      ? inp.options.map((x) => String(x || "").trim()).filter(Boolean)
      : typeof inp.fieldoptions === "string" && inp.fieldoptions.trim()
        ? inp.fieldoptions
            .split(/[,;\r\n|]+/)
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
    const reqVal = inp.required;
    const required = reqVal === false || /^(0|false|off|no)$/i.test(String(reqVal ?? "1").trim()) ? false : true;
    const out = {
      id: Number(inp.id || 0),
      name,
      type: mappedType,
      service_type: String(inp.service_type || serviceType || "IMEI").trim().toUpperCase(),
      placeholder: String(inp.placeholder || inp.description || "").trim(),
      required,
      options: opts,
    };
    if (inp.min !== undefined && inp.min !== null && Number.isFinite(Number(inp.min))) out.min = Number(inp.min);
    if (inp.max !== undefined && inp.max !== null && Number.isFinite(Number(inp.max))) out.max = Number(inp.max);
    if (inp.defaultValue !== undefined) out.defaultValue = inp.defaultValue;
    return out;
  }

  function normalizeServiceInputs(rawInputs, serviceType) {
    const list = Array.isArray(rawInputs) ? rawInputs : [];
    const seen = new Set();
    const out = [];
    for (const inp of list) {
      const normalized = normalizeInputListItem(inp, serviceType);
      if (!normalized) continue;
      const key = normalized.name.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(normalized);
    }
    return out;
  }

  function parseDhruInputs(dhruRow, serviceType) {
    const out = [];
    const seen = new Set();
    const pushUnique = (item) => {
      const normalized = normalizeInputListItem(item, serviceType);
      if (!normalized) return;
      const key = normalized.name.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) return;
      seen.add(key);
      out.push(normalized);
    };

    const customMeta = dhruRow && dhruRow.CUSTOM;
    if (customMeta && typeof customMeta === "object" && String(customMeta.allow ?? "1") !== "0") {
      pushUnique({
        name: String(customMeta.customname || "IMEI").trim() || "IMEI",
        type: "text",
        placeholder: String(customMeta.custominfo || "").trim(),
        required: true,
      });
    }

    const reqCustom = dhruRow && dhruRow["Requires.Custom"];
    const customArr = Array.isArray(reqCustom)
      ? reqCustom
      : reqCustom && typeof reqCustom === "object"
        ? Object.values(reqCustom)
        : [];
    for (const cf of customArr) {
      pushUnique(cf);
    }

    const maxQnt = Number(dhruRow && dhruRow.MAXQNT);
    const minQnt = Math.max(1, Number((dhruRow && dhruRow.MINQNT) || 1));
    const hasQntFlag = dhruRow && (dhruRow.QNT !== undefined || dhruRow.MAXQNT !== undefined);
    if (hasQntFlag && ((Number.isFinite(maxQnt) && maxQnt > 1) || (Number(dhruRow.QNT || 0) >= 1 && serviceType !== "IMEI"))) {
      const safeMax = Number.isFinite(maxQnt) && maxQnt >= minQnt ? maxQnt : minQnt;
      pushUnique({
        name: "QNT",
        type: "number",
        required: true,
        min: minQnt,
        max: safeMax,
        defaultValue: String(minQnt),
        placeholder: safeMax > minQnt ? `Quantity (${minQnt} - ${safeMax})` : `Quantity (${minQnt})`,
      });
    }
    return out;
  }

  function normalizeSvcName(name) {
    return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function mergeHybridServices({ phpRaw, dhruRaw, desktopRaw, desktopOk = false }) {
    const desktopRows = Array.isArray(desktopRaw)
      ? desktopRaw
      : desktopRaw && typeof desktopRaw === "object"
        ? Object.values(desktopRaw)
        : [];
    if (desktopOk && desktopRows.length === 0) {
      return { flat: [], groups: [] };
    }
    const phpRows = Array.isArray(phpRaw)
      ? phpRaw
      : phpRaw && typeof phpRaw === "object"
        ? Object.values(phpRaw)
        : [];

    const desktopById = new Map();
    const desktopByName = new Map();
    const hasAppExplicitFilter =
      Boolean(desktopOk) ||
      desktopRows.some((d) => d && (d.app_service_enabled === true || d.app_service_enabled === false));
    for (const d of desktopRows) {
      if (!d || typeof d !== "object") continue;
      const did = Number(d.service_id || d.id || 0);
      const dname = normalizeSvcName(d.name || d.title);
      if (did) desktopById.set(did, d);
      if (dname && !desktopByName.has(dname)) desktopByName.set(dname, d);
    }

    const groupMap = new Map();
    const flat = [];
    const phpSeenIds = new Set();
    const phpSeenNames = new Set();
    const addedIds = new Set();

    const pushServiceItem = (item) => {
      if (!item || !item.id || !item.name) return;
      if (addedIds.has(item.id)) return;
      addedIds.add(item.id);
      flat.push(item);
      if (!groupMap.has(item.group)) groupMap.set(item.group, []);
      groupMap.get(item.group).push(item);
    };

    // 1. Check services from PHP API (/api/servicelist)
    for (const row of phpRows) {
      if (!row || typeof row !== "object") continue;
      const code = Number(row.service || row.service_id || row.id || 0);
      const name = String(row.name || row.title || "").trim();
      if (!code || !name) continue;
      const nameNorm = normalizeSvcName(name);
      const desktopMeta = desktopById.get(code) || desktopByName.get(nameNorm) || null;
      if (desktopMeta && desktopMeta.app_service_enabled === false) {
        continue;
      }
      if (hasAppExplicitFilter && !desktopMeta) {
        continue;
      }
      const isRented = Boolean(row.is_rented || (desktopMeta && desktopMeta.is_rented));
      const rawPrice = isRented ? 0 : Number(row.price ?? (desktopMeta && desktopMeta.price) ?? 0);
      const safePrice = Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0;
      const serviceType = String((desktopMeta && desktopMeta.service_type) || "CHECK").trim().toUpperCase();
      const groupName = String((desktopMeta && desktopMeta.group_name) || "Check Services").trim();
      const delivery = String(row.time || (desktopMeta && (desktopMeta.time || desktopMeta.delivery_time)) || "Instant").trim();
      const isRent = isRented || /\b(rent|thuê)\b/i.test(`${name} ${serviceType} ${groupName}`);
      const desktopId = desktopMeta ? Number(desktopMeta.service_id || desktopMeta.id || code) : code;

      phpSeenIds.add(code);
      if (desktopId) phpSeenIds.add(desktopId);
      phpSeenIds.add(9000000 + code);
      phpSeenNames.add(nameNorm);

      pushServiceItem({
        id: code,
        phpServiceCode: code,
        desktopServiceId: desktopId,
        name,
        price: safePrice,
        priceText: formatExactPriceText(safePrice),
        free: safePrice <= 0,
        isRented,
        isRent,
        group: groupName,
        serviceType,
        apiSource: "php",
        delivery,
        description: stripBasicHtml(row.description || (desktopMeta && desktopMeta.description) || ""),
        inputs: normalizeServiceInputs((desktopMeta && desktopMeta.inputs) || row.inputs, serviceType),
      });
    }

    // 2. Remaining Server / Remote / non-Check services from DHRU API (/api/dhru action=imeiservicelist)
    const dhruSucc = dhruRaw && Array.isArray(dhruRaw.SUCCESS) ? dhruRaw.SUCCESS[0] : null;
    const dhruListObj = dhruSucc && dhruSucc.LIST;
    const dhruBuckets = Array.isArray(dhruListObj)
      ? dhruListObj
      : dhruListObj && typeof dhruListObj === "object"
        ? Object.values(dhruListObj)
        : [];

    const dhruSeenIds = new Set();
    const dhruSeenNames = new Set();
    for (const bucket of dhruBuckets) {
      if (!bucket || typeof bucket !== "object") continue;
      const bucketType = String(bucket.GROUPTYPE || "SERVER").trim().toUpperCase();
      const bucketName = String(bucket.GROUPNAME || (bucketType === "REMOTE" ? "Remote Services" : "Server Services")).trim();
      const svcMap = bucket.SERVICES;
      const svcList = Array.isArray(svcMap)
        ? svcMap
        : svcMap && typeof svcMap === "object"
          ? Object.values(svcMap)
          : [];

      for (const s of svcList) {
        if (!s || typeof s !== "object") continue;
        const sid = Number(s.SERVICEID || s.service_id || s.id || 0);
        const name = String(s.SERVICENAME || s.name || "").trim();
        if (!sid || !name) continue;
        const nameNorm = normalizeSvcName(name);
        const stype = String(s.SERVICETYPE || bucketType || "SERVER").trim().toUpperCase();
        const isServerOrRemote =
          stype === "SERVER" ||
          stype === "REMOTE" ||
          stype === "FILE" ||
          bucketType === "SERVER" ||
          bucketType === "REMOTE" ||
          bucketType === "FILE" ||
          Number(s.SERVER || 0) >= 1;

        // Avoid duplicating PHP Check services when PHP list is present (bridge rows sit at 9000000+id).
        if (phpRows.length > 0 && (sid >= 9000000 || phpSeenIds.has(sid) || phpSeenNames.has(nameNorm))) {
          continue;
        }
        // Only pull DHRU IMEI rows if PHP list wasn't available or it is not a PHP Check duplicate
        if (!isServerOrRemote && stype === "IMEI" && phpRows.length > 0 && phpSeenNames.has(nameNorm)) {
          continue;
        }

        const desktopMeta = desktopById.get(sid) || desktopByName.get(nameNorm) || null;
        if (desktopMeta && desktopMeta.app_service_enabled === false) {
          continue;
        }
        if (hasAppExplicitFilter && !desktopMeta) {
          continue;
        }
        const rawPrice = Number(s.CREDIT ?? s.price ?? (desktopMeta && desktopMeta.price) ?? 0);
        const safePrice = Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0;
        const delivery = String(s.TIME || (desktopMeta && (desktopMeta.time || desktopMeta.delivery_time)) || "Instant").trim();
        const parsedInputs = parseDhruInputs(s, stype);
        const inputs = parsedInputs.length
          ? parsedInputs
          : normalizeServiceInputs(desktopMeta && desktopMeta.inputs, stype);
        const isRent = /\b(rent|thuê)\b/i.test(`${name} ${stype} ${bucketName}`);

        dhruSeenIds.add(sid);
        if (desktopMeta && desktopMeta.id) dhruSeenIds.add(Number(desktopMeta.id));
        dhruSeenNames.add(nameNorm);

        const rowApiSource = desktopMeta && desktopMeta.api_source === "php" ? "php" : "dhru";

        pushServiceItem({
          id: sid,
          phpServiceCode: rowApiSource === "php" ? (desktopMeta && Number(desktopMeta.php_service_id || desktopMeta.service_id || sid)) : undefined,
          dhruServiceId: sid,
          desktopServiceId: desktopMeta ? Number(desktopMeta.service_id || desktopMeta.id || sid) : sid,
          name,
          price: safePrice,
          priceText: formatExactPriceText(safePrice),
          free: safePrice <= 0,
          isRented: false,
          isRent,
          group: bucketName,
          serviceType: stype,
          apiSource: rowApiSource,
          delivery,
          description: stripBasicHtml(s.INFO || (desktopMeta && desktopMeta.description) || ""),
          inputs,
        });
      }
    }

    // 3. Fill any remaining Desktop services (e.g. when DHRU/PHP list omitted them or wasn't available)
    const haveDhru = dhruBuckets.length > 0;
    const havePhp = phpRows.length > 0;
    if (desktopOk || !havePhp || !haveDhru) {
      const lookup = phpRaw ? buildGetlistPriceLookup(phpRaw) : null;
      for (const row of desktopRows) {
        if (!row || typeof row !== "object") continue;
        if (row.app_service_enabled === false) continue;
        const id = Number(row.service_id || row.id || row.service || 0);
        const name = String(row.name || row.title || "").trim();
        if (!id || !name) continue;
        const nameNorm = normalizeSvcName(name);
        if (phpSeenIds.has(id) || phpSeenNames.has(nameNorm) || dhruSeenIds.has(id) || dhruSeenNames.has(nameNorm)) {
          continue;
        }
        const getlistMatch =
          lookup && (lookup.byIdName.get(`${id}::${nameNorm}`) || lookup.byUniqueName.get(nameNorm));
        const isRented = Boolean(row.is_rented || (getlistMatch && getlistMatch.isRented));
        const rawPrice = isRented ? 0 : getlistMatch ? getlistMatch.price : Number(row.price ?? 0);
        const safePrice = Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0;
        const serviceType = String(row.service_type || "IMEI").trim().toUpperCase();
        const groupName = String(row.group_name || serviceType || "API Services").trim();
        const delivery = String(row.time || row.delivery_time || "Instant").trim();
        const isRent = isRented || /\b(rent|thuê)\b/i.test(`${name} ${serviceType} ${groupName}`);
        const isServerLike = /^(SERVER|REMOTE|FILE)$/.test(serviceType) || /\b(server|remote|file)\b/i.test(groupName);
        const rowApiSource = row.api_source === "php" ? "php" : isServerLike ? "desktop-server" : "desktop";
        pushServiceItem({
          id,
          desktopServiceId: id,
          name,
          price: safePrice,
          priceText: formatExactPriceText(safePrice),
          free: safePrice <= 0,
          isRented,
          isRent,
          group: groupName,
          serviceType,
          apiSource: rowApiSource,
          delivery,
          description: stripBasicHtml(row.description || ""),
          inputs: normalizeServiceInputs(row.inputs, serviceType),
        });
      }
    }

    const groups = Array.from(groupMap.entries()).map(([name, items]) => ({ name, items }));
    return { flat, groups };
  }

  function normalizeAccountServices(rawList, getlistRaw) {
    const rows = Array.isArray(rawList)
      ? rawList
      : rawList && typeof rawList === "object"
        ? Object.values(rawList)
        : [];
    const lookup = getlistRaw ? buildGetlistPriceLookup(getlistRaw) : null;
    const groupMap = new Map();
    const flat = [];

    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const id = Number(row.service_id || row.id || row.service || 0);
      const name = String(row.name || row.title || "").trim();
      if (!id || !name) continue;
      const nameNorm = name.toLowerCase().replace(/\s+/g, " ");
      const getlistMatch =
        lookup && (lookup.byIdName.get(`${id}::${nameNorm}`) || lookup.byUniqueName.get(nameNorm));

      const isRented = Boolean(row.is_rented || (getlistMatch && getlistMatch.isRented));
      const rawPrice =
        isRented
          ? 0
          : getlistMatch
            ? getlistMatch.price
            : Number(row.price ?? 0);
      const safePrice = Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0;
      const groupName = String(row.group_name || row.service_type || "API Services").trim();
      const serviceType = String(row.service_type || "IMEI").trim().toUpperCase();
      const delivery = String(row.time || row.delivery_time || "Instant").trim();
      const isRent = isRented || /\b(rent|thuê)\b/i.test(`${name} ${serviceType} ${groupName}`);
      const item = {
        id,
        name,
        price: safePrice,
        priceText: formatExactPriceText(safePrice),
        free: safePrice <= 0,
        isRented,
        isRent,
        group: groupName,
        serviceType,
        delivery,
        description: String(row.description || "").trim(),
        inputs: normalizeServiceInputs(row.inputs, serviceType),
      };
      flat.push(item);
      if (!groupMap.has(groupName)) groupMap.set(groupName, []);
      groupMap.get(groupName).push(item);
    }

    const groups = Array.from(groupMap.entries()).map(([name, items]) => ({ name, items }));
    return { flat, groups };
  }

  function normalizeOrders(rawOrders) {
    const rows = Array.isArray(rawOrders) ? rawOrders : [];
    return rows.map((o) => {
      const rawReport = String(o.result || o.comments || "").trim();
      const identifier = String(o.imei || o.input || "").trim();
      const serviceName = String(o.service_name || "Check").trim();
      const priceNum = Number(o.price ?? 0);
      const safePrice = Number.isFinite(priceNum) ? Math.max(0, priceNum) : 0;
      return {
        orderId: Number(o.order_id || o.id || 0),
        identifier,
        service: serviceName,
        price: safePrice,
        priceText: safePrice.toFixed(2),
        status: String(o.status || "Pending"),
        rawReport,
        parsed:
          rawReport && parserMod
            ? parserMod.parseReport(rawReport, { service: serviceName, identifier })
            : null,
        createdAt: o.created_at || "",
      };
    });
  }

  async function requestJson(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = Object.assign({ Accept: "application/json" }, options.headers || {});
    const hasBody = options.body !== undefined && options.body !== null;
    if (hasBody && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const cap = typeof window !== "undefined" ? window.Capacitor : null;
    const capHttp = cap && cap.Plugins && cap.Plugins.CapacitorHttp;
    if (isNativeCapacitor() && capHttp && typeof capHttp.request === "function") {
      const resp = await capHttp.request({
        url,
        method,
        headers,
        data: hasBody ? options.body : undefined,
        connectTimeout: 15000,
        readTimeout: 15000,
      });
      return {
        status: Number(resp.status || 200),
        data: typeof resp.data === "string" ? JSON.parse(resp.data || "{}") : resp.data || {},
      };
    }

    const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 15000;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
    let resp;
    try {
      resp = await fetch(url, {
        method,
        headers,
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined,
        body: hasBody ? JSON.stringify(options.body) : undefined,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
    const text = await resp.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch (e) {
      data = { success: false, message: text || "Invalid server response" };
    }
    return { status: resp.status, data };
  }

  async function postLocalProxy(path, payload, timeoutMs = 15000) {
    return requestJson(path, { method: "POST", body: payload, timeoutMs });
  }

  async function login(serverBase, { username, password }) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/login", { serverBase, username, password });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/login`, {
      method: "POST",
      body: {
        username: String(username || "").trim(),
        password: String(password || ""),
        device_name: "iUnlock Service iOS",
      },
    });
  }

  async function verifyOtp(serverBase, { pending_token, otp_code }) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/otp", { serverBase, pending_token, otp_code });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/login/otp`, {
      method: "POST",
      body: {
        pending_token: String(pending_token || ""),
        otp_code: String(otp_code || "").trim(),
        device_name: "iUnlock Service iOS",
      },
    });
  }

  async function registerRequest(serverBase, { username, email, password, currency }) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/register/request", {
        serverBase,
        username,
        email,
        password,
        currency,
      });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/register/request`, {
      method: "POST",
      body: {
        username: String(username || "").trim(),
        email: String(email || "").trim(),
        password: String(password || ""),
        currency: String(currency || "USD").trim().toUpperCase(),
      },
    });
  }

  async function registerVerify(serverBase, { email, otp }) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/register/verify", { serverBase, email, otp });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/register/verify`, {
      method: "POST",
      body: {
        email: String(email || "").trim(),
        otp: String(otp || "").trim(),
        device_name: "iUnlock Service iOS",
      },
    });
  }

  async function logout(serverBase, token) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/logout", { serverBase, token });
    }
    if (!token) return { status: 200, data: { success: true } };
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => ({ status: 200, data: { success: true } }));
  }

  /** Merge exact paid + overdue/spendable wallet fields from /api/balance into desktop user payload. */
  function mergeUserBalance(user, balData) {
    if (!user || typeof user !== "object") return user;
    const obj = balData && (balData.object || balData.data || balData);
    if (!balData || !balData.success || !obj || typeof obj !== "object") return user;
    const merged = Object.assign({}, user);
    const assignNum = (srcKey, dstKey, asStr) => {
      const n = Number(obj[srcKey]);
      if (obj[srcKey] !== undefined && obj[srcKey] !== null && Number.isFinite(n)) {
        merged[dstKey] = asStr ? String(obj[srcKey]) : n;
        return n;
      }
      return null;
    };
    const paid = assignNum("paid_balance", "paid_balance", false);
    if (paid !== null) merged.balance = String(obj.paid_balance);
    assignNum("account_balance", "account_balance", false);
    const odRem = assignNum("over_due_remaining", "over_due_remaining", false);
    if (odRem !== null) merged.overdue_remain = String(obj.over_due_remaining);
    if (obj.over_due_debt !== undefined && obj.over_due_debt !== null && Number.isFinite(Number(obj.over_due_debt))) {
      merged.overdue_debt = String(obj.over_due_debt);
    }
    assignNum("over_due_limit", "overdue_limit", false);
    assignNum("unpaid_spendable", "unpaid_spendable", false);
    if (obj.account_type) merged.account_type = String(obj.account_type);
    return merged;
  }

  async function me(serverBase, token) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/me", { serverBase, token });
    }
    const base = normalizeBase(serverBase);
    const resp = await requestJson(`${base}/api/desktop/me`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp && resp.data && resp.data.success && resp.data.user && resp.data.user.api_key) {
      const balResp = await requestJson(`${base}/api/balance`, {
        method: "POST",
        body: { key: String(resp.data.user.api_key).trim(), accountinfo: "balance" },
      }).catch(() => null);
      if (balResp && balResp.data && balResp.data.success) {
        resp.data = Object.assign({}, resp.data, {
          user: mergeUserBalance(resp.data.user, balResp.data),
        });
      }
    }
    return resp;
  }

  async function services(serverBase, { token, apiKey, dhruKey, username } = {}) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/services", { serverBase, token, apiKey, dhruKey, username });
    }
    const base = normalizeBase(serverBase);
    const phpKey = String(apiKey || "").trim();
    const effDhruKey = String(dhruKey || phpKey || "").trim();
    const cleanUser = String(username || "").trim();

    const [desktopResp, getlistResp, dhruResp] = await Promise.all([
      token
        ? requestJson(`${base}/api/desktop/services`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null)
        : Promise.resolve(null),
      phpKey
        ? requestJson(`${base}/api/servicelist`, {
            method: "POST",
            body: { key: phpKey, accountinfo: "servicelist" },
          }).catch(() => null)
        : Promise.resolve(null),
      effDhruKey && cleanUser
        ? requestJson(`${base}/api/dhru`, {
            method: "POST",
            body: {
              username: cleanUser,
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
      return {
        status: (errResp && errResp.status) || 400,
        data: (errResp && errResp.data) || { success: false, message: "Failed to load services" },
      };
    }

    const desktopRaw = desktopOk ? desktopResp.data.data || desktopResp.data.object || [] : [];
    const normalized = mergeHybridServices({
      phpRaw: phpOk ? phpRaw : null,
      dhruRaw: dhruOk ? dhruResp.data : null,
      desktopRaw,
      desktopOk,
    });
    if (!normalized.flat.length) {
      const failedResp = [desktopResp, getlistResp, dhruResp].find((r) => r && r.status >= 400);
      if (failedResp) {
        return {
          status: failedResp.status,
          data: failedResp.data || { success: false, message: "Failed to load services" },
        };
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

    return {
      status: 200,
      data: {
        success: true,
        source,
        count: normalized.flat.length,
        services: normalized.flat,
        groups: normalized.groups,
      },
    };
  }

  async function orders(serverBase, token) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/orders", { serverBase, token });
    }
    const base = normalizeBase(serverBase);
    const resp = await requestJson(`${base}/api/desktop/orders`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.data || !resp.data.success || !Array.isArray(resp.data.data)) {
      return {
        status: resp.status >= 400 ? resp.status : 502,
        data: resp.data || { success: false, message: "Unable to read orders" },
      };
    }
    return { status: 200, data: { success: true, orders: normalizeOrders(resp.data.data) } };
  }

  async function notifications(serverBase, token) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/notifications", { serverBase, token });
    }
    const base = normalizeBase(serverBase);
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const resp = await requestJson(`${base}/api/desktop/notifications`, {
      method: "GET",
      headers,
    });
    if (!resp.data || !resp.data.success || !Array.isArray(resp.data.data)) {
      return {
        status: resp.status >= 400 ? resp.status : 502,
        data: resp.data || { success: false, message: "Unable to read notifications", data: [] },
      };
    }
    return { status: 200, data: resp.data };
  }

  async function placeCheck(serverBase, payload) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/check", Object.assign({ serverBase }, payload));
    }
    const token = String(payload.token || "").trim();
    const phpKey = String(payload.apiKey || "").trim();
    const dhruKey = String(payload.dhruKey || phpKey || "").trim();
    const username = String(payload.username || "").trim();
    const apiSource = String(payload.apiSource || "").toLowerCase();

    if (!token && !(apiSource === "php" && phpKey) && !(apiSource === "dhru" && dhruKey && username)) {
      return {
        status: 401,
        data: { ok: false, requireAuth: true, error: "Please sign in before running a check." },
      };
    }

    const analysis = idMod ? idMod.analyzeIdentifier(payload.identifier || "") : { valid: true, normalized: payload.identifier };
    const hasCustom = payload.customInputs && typeof payload.customInputs === "object" && Object.keys(payload.customInputs).length > 0;
    const isRent = Boolean(payload.isRent);
    const qntNum = Number(payload.qnt || (payload.customInputs && payload.customInputs.QNT) || 0);
    if (!analysis.valid && !hasCustom && !isRent && qntNum <= 0) {
      return { status: 400, data: { ok: false, error: analysis.error, analysis } };
    }

    const base = normalizeBase(serverBase);
    const identifier = analysis.normalized || String(payload.identifier || "").trim() || (isRent ? "1" : "");

    let executedApiSource = apiSource || "desktop";
    let orderId = null;
    let statusText = "In Process";
    let rawReport = "";
    let serverPrice = null;
    let messageText = "";
    let usedDesktopFallback = false;

    // 1. Check services via PHP API (/api/service)
    if (apiSource === "php" && phpKey) {
      const phpBody = Object.assign(
        {
          key: phpKey,
          service: String(payload.phpServiceCode || payload.serviceId || ""),
          imei: identifier,
        },
        hasCustom ? payload.customInputs : {}
      );
      const phpResp = await requestJson(`${base}/api/service`, {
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
        return {
          status: 400,
          data: {
            ok: false,
            mode: "live",
            error: phpErr || "Check failed via PHP API",
            analysis,
          },
        };
      }
    }
    // 2. Server / Remote services via DHRU API (/api/dhru placeimeiorder)
    else if (apiSource === "dhru" && dhruKey && username) {
      const dhruTargetId = Number(payload.dhruServiceId || payload.serviceId || 0);
      const xmlParams = buildDhruParametersXml({
        serviceId: dhruTargetId,
        imei: identifier,
        qnt: qntNum,
        customInputs: payload.customInputs,
      });
      const dhruResp = await requestJson(`${base}/api/dhru`, {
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
        return {
          status: 400,
          data: {
            ok: false,
            mode: "live",
            error: dhruErr || "Server/Remote order failed via DHRU API",
            analysis,
          },
        };
      }
    } else {
      usedDesktopFallback = true;
    }

    // 3. Fallback to /api/desktop/order when needed
    if (usedDesktopFallback) {
      if (!token) {
        return {
          status: 401,
          data: { ok: false, requireAuth: true, error: "Please sign in before running a check." },
        };
      }
      const orderPayload = {
        service_id: Number(payload.desktopServiceId || payload.serviceId || 0),
        imei: identifier,
      };
      if (hasCustom) orderPayload.custom_inputs = payload.customInputs;
      const resp = await requestJson(`${base}/api/desktop/order`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: orderPayload,
      });
      if (!resp.data || !resp.data.success) {
        return {
          status: resp.status >= 400 ? resp.status : 400,
          data: {
            ok: false,
            mode: "live",
            error: (resp.data && (resp.data.message || resp.data.error)) || "Order failed",
            analysis,
          },
        };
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

    let updatedUser = null;
    if (token) {
      try {
        const meResp = await me(base, token);
        if (meResp.data && meResp.data.success && meResp.data.user) {
          updatedUser = meResp.data.user;
        }
      } catch (e) {}
    }

    let chargedPrice = payload.servicePrice !== undefined ? Number(payload.servicePrice) : null;
    if (serverPrice !== null) {
      chargedPrice = serverPrice;
    } else if (
      payload.beforeBalance !== undefined &&
      payload.beforeBalance !== null &&
      updatedUser &&
      Number.isFinite(Number(updatedUser.balance))
    ) {
      const diff = Number(payload.beforeBalance) - Number(updatedUser.balance);
      if (Number.isFinite(diff) && diff >= 0) {
        chargedPrice = Math.round(diff * 10000) / 10000;
      }
    }

    const parsed =
      rawReport && parserMod
        ? parserMod.parseReport(rawReport, { service: payload.serviceName || "", identifier })
        : null;

    return {
      status: 200,
      data: {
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
      },
    };
  }

  async function pollOrder(serverBase, { token, orderId, apiSource, apiKey, dhruKey, username }) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/orders/poll", { serverBase, token, orderId, apiSource, apiKey, dhruKey, username });
    }
    const base = normalizeBase(serverBase);
    const effDhruKey = String(dhruKey || apiKey || "").trim();
    const cleanUser = String(username || "").trim();

    if (apiSource === "dhru" && effDhruKey && cleanUser && orderId) {
      const [dhruResp, meResp] = await Promise.all([
        requestJson(`${base}/api/dhru`, {
          method: "POST",
          body: {
            username: cleanUser,
            apiaccesskey: effDhruKey,
            action: "getimeiorder",
            requestformat: "JSON",
            parameters: buildDhruParametersXml({ serviceId: orderId }),
          },
        }).catch(() => null),
        token ? me(base, token).catch(() => null) : Promise.resolve(null),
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
        return {
          status: 200,
          data: {
            ok: true,
            orderId,
            status,
            rawReport,
            parsed: rawReport && parserMod ? parserMod.parseReport(rawReport, {}) : null,
            user: meResp && meResp.data && meResp.data.success ? meResp.data.user : null,
          },
        };
      }
    }

    const [ordResp, meResp] = await Promise.all([
      orders(base, token),
      token ? me(base, token).catch(() => null) : Promise.resolve(null),
    ]);
    if (!ordResp.data || !ordResp.data.success) {
      return { status: 502, data: { ok: false, error: "Unable to read orders" } };
    }
    const found = ordResp.data.orders.find((o) => Number(o.orderId) === Number(orderId));
    if (!found) {
      return { status: 404, data: { ok: false, error: "Order not found" } };
    }
    return {
      status: 200,
      data: {
        ok: true,
        orderId: found.orderId,
        status: found.status,
        price: found.price,
        rawReport: found.rawReport,
        parsed: found.parsed,
        user: meResp && meResp.data && meResp.data.success ? meResp.data.user : null,
      },
    };
  }

  async function biometricChallenge(serverBase, { username, credentialId } = {}) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/biometric/challenge", { serverBase, username, credentialId });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/biometric/challenge`, {
      method: "POST",
      body: {
        username: String(username || "").trim(),
        credential_id: String(credentialId || "").trim() || undefined,
      },
    });
  }

  async function biometricRegister(serverBase, { token, credentialId, publicKey, deviceName } = {}) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/biometric/register", {
        serverBase,
        token,
        credentialId,
        publicKey,
        deviceName,
      });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/biometric/register`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: {
        credential_id: String(credentialId || ""),
        public_key: String(publicKey || ""),
        device_name: String(deviceName || "iUnlock Service iPhone"),
      },
    });
  }

  async function biometricVerify(serverBase, payload = {}) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/biometric/verify", Object.assign({ serverBase }, payload));
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/biometric/verify`, {
      method: "POST",
      body: {
        challenge_id: String(payload.challengeId || ""),
        credential_id: String(payload.credentialId || ""),
        signature: String(payload.signature || ""),
        authenticator_data: String(payload.authenticatorData || ""),
        client_data_json: String(payload.clientDataJson || ""),
        device_name: String(payload.deviceName || "iUnlock Service iPhone"),
      },
    });
  }

  async function biometricRevoke(serverBase, { token, credentialId } = {}) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/biometric/revoke", { serverBase, token, credentialId });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/biometric/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: { credential_id: String(credentialId || "") },
    });
  }

  async function requestAccountDeletion(serverBase, { token, password, username, confirm } = {}) {
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/delete", { serverBase, token, password, username, confirm: confirm !== false });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/account/delete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: {
        password: String(password || ""),
        current_password: String(password || ""),
        username: String(username || ""),
        confirm: confirm !== false,
      },
    });
  }

  function md5Hex(str) {
    const utf8 = unescape(encodeURIComponent(String(str || "")));
    const n = utf8.length;
    const words = [];
    for (let i = 0; i < n; i++) {
      words[i >> 2] = (words[i >> 2] || 0) | ((utf8.charCodeAt(i) & 0xff) << ((i % 4) * 8));
    }
    words[n >> 2] = (words[n >> 2] || 0) | (0x80 << ((n % 4) * 8));
    const wordLen = (((n + 8) >> 6) + 1) * 16;
    while (words.length < wordLen) words.push(0);
    words[wordLen - 2] = n * 8;

    const S = [
      7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K = [];
    for (let i = 0; i < 64; i++) {
      K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
    }

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;

    for (let i = 0; i < words.length; i += 16) {
      let A = a0;
      let B = b0;
      let C = c0;
      let D = d0;
      for (let j = 0; j < 64; j++) {
        let F;
        let g;
        if (j < 16) {
          F = (B & C) | (~B & D);
          g = j;
        } else if (j < 32) {
          F = (D & B) | (~D & C);
          g = (5 * j + 1) % 16;
        } else if (j < 48) {
          F = B ^ C ^ D;
          g = (3 * j + 5) % 16;
        } else {
          F = C ^ (B | ~D);
          g = (7 * j) % 16;
        }
        const sum = (A + F + K[j] + (words[i + g] >>> 0)) >>> 0;
        A = D;
        D = C;
        C = B;
        B = (B + ((sum << S[j]) | (sum >>> (32 - S[j])))) >>> 0;
      }
      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }

    const toHex = (val) => {
      let out = "";
      for (let i = 0; i < 4; i++) {
        out += ((val >>> (i * 8)) & 0xff).toString(16).padStart(2, "0");
      }
      return out;
    };
    return toHex(a0) + toHex(b0) + toHex(c0) + toHex(d0);
  }

  function resolveAvatarUrl(serverBase, rawUrl) {
    const clean = String(rawUrl || "").trim();
    if (!clean || clean === "null" || clean === "undefined") return "";
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(clean)) return clean;
    if (/^https?:\/\//i.test(clean)) return clean;
    if (/^(?:javascript|vbscript|data):/i.test(clean)) return "";
    const base = normalizeBase(serverBase);
    return `${base}/${clean.replace(/^\/+/, "")}`;
  }

  function buildFallbackAvatarUrl(serverBase, { email, username, name } = {}) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (cleanEmail) {
      return `https://www.gravatar.com/avatar/${md5Hex(cleanEmail)}?s=200&d=identicon`;
    }
    const label = String(username || name || "").trim();
    if (label) {
      return `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=252d3d&color=f59e0b&bold=true`;
    }
    return "";
  }

  async function avatar(serverBase, { token, identifier, email, username, name } = {}) {
    const cleanIdent = String(identifier || username || email || "").trim();
    const base = normalizeBase(serverBase);
    if (!cleanIdent) {
      return { status: 400, data: { success: false, avatar_url: "" } };
    }
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/account/avatar", {
        serverBase: base,
        token,
        identifier: cleanIdent,
        email: String(email || "").trim(),
        username: String(username || "").trim(),
        name: String(name || "").trim(),
      });
    }

    const qs = `identifier=${encodeURIComponent(cleanIdent)}`;
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    try {
      const deskResp = await requestJson(`${base}/api/desktop/avatar?${qs}`, {
        method: "GET",
        headers: authHeaders,
        timeoutMs: 5000,
      });
      if (deskResp && deskResp.status < 400 && deskResp.data && deskResp.data.success && deskResp.data.avatar_url) {
        return {
          status: 200,
          data: {
            success: true,
            avatar_url: resolveAvatarUrl(base, deskResp.data.avatar_url),
            source: "desktop-api",
          },
        };
      }
    } catch (e) {}

    try {
      const webResp = await requestJson(`${base}/auth/avatar?${qs}`, {
        method: "GET",
        headers: { "X-Requested-With": "XMLHttpRequest" },
        timeoutMs: 5000,
      });
      if (webResp && webResp.status < 400 && webResp.data && webResp.data.success && webResp.data.avatar_url) {
        return {
          status: 200,
          data: {
            success: true,
            avatar_url: resolveAvatarUrl(base, webResp.data.avatar_url),
            source: "auth-avatar",
          },
        };
      }
    } catch (e) {}

    const fallbackUrl = buildFallbackAvatarUrl(base, { email, username: username || cleanIdent, name });
    return {
      status: fallbackUrl ? 200 : 404,
      data: {
        success: Boolean(fallbackUrl),
        avatar_url: fallbackUrl,
        fallback: true,
        source: email ? "gravatar" : "ui-avatars",
      },
    };
  }

  async function depositGateways(serverBase, opts = {}) {
    const cleanToken = typeof opts === "string" ? opts.trim() : String((opts && opts.token) || "").trim();
    if (!cleanToken) {
      return { status: 401, data: { success: false, message: "Missing session token" } };
    }
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/deposit/gateways", { serverBase, token: cleanToken });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/gateways`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cleanToken}` },
      timeoutMs: 10000,
    });
  }

  async function createDeposit(serverBase, { token, amount, gateway } = {}) {
    const cleanToken = String(token || "").trim();
    if (!cleanToken) {
      return { status: 401, data: { success: false, message: "Missing session token" } };
    }
    const cleanAmount = Number(amount);
    const cleanGateway = String(gateway || "").trim();
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || !cleanGateway) {
      return { status: 400, data: { success: false, message: "Valid amount and gateway are required" } };
    }
    const resp = shouldUseLocalProxy()
      ? await postLocalProxy(
          "/api/deposit/create",
          {
            serverBase,
            token: cleanToken,
            amount: cleanAmount,
            gateway: cleanGateway,
          },
          25000,
        )
      : await requestJson(`${normalizeBase(serverBase)}/api/desktop/deposit/create`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cleanToken}` },
          body: { amount: cleanAmount, gateway: cleanGateway },
          timeoutMs: 25000,
        });
    if (resp && resp.data && typeof resp.data === "object" && "redirect_url" in resp.data) {
      const cleanData = Object.assign({}, resp.data);
      delete cleanData.redirect_url;
      return { status: resp.status, data: cleanData };
    }
    return resp;
  }

  async function depositStatus(serverBase, { token, invoiceId } = {}) {
    const cleanToken = String(token || "").trim();
    if (!cleanToken) {
      return { status: 401, data: { success: false, message: "Missing session token" } };
    }
    const cleanId = String(invoiceId || "").trim();
    if (!cleanId) {
      return { status: 400, data: { success: false, message: "Missing invoice ID" } };
    }
    if (shouldUseLocalProxy()) {
      return postLocalProxy("/api/deposit/status", {
        serverBase,
        token: cleanToken,
        invoiceId: cleanId,
      });
    }
    const base = normalizeBase(serverBase);
    return requestJson(`${base}/api/desktop/deposit/status/${encodeURIComponent(cleanId)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cleanToken}` },
      timeoutMs: 8000,
    });
  }

  function streamDepositStatus(serverBase, { token, invoiceId, onEvent, onEnd } = {}) {
    const cleanToken = String(token || "").trim();
    const cleanId = String(invoiceId || "").trim();
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (!cleanToken || !cleanId || typeof fetch !== "function") {
      return { abort() {} };
    }
    const useProxy = shouldUseLocalProxy();
    const url = useProxy
      ? "/api/deposit/stream"
      : `${normalizeBase(serverBase)}/api/desktop/deposit/stream/${encodeURIComponent(cleanId)}`;
    const init = useProxy
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify({ serverBase, token: cleanToken, invoiceId: cleanId }),
          signal: ctrl ? ctrl.signal : undefined,
        }
      : {
          method: "GET",
          headers: { Authorization: `Bearer ${cleanToken}`, Accept: "text/event-stream" },
          signal: ctrl ? ctrl.signal : undefined,
        };

    fetch(url, init)
      .then(async (resp) => {
        const ctype = String(resp.headers.get("content-type") || "").toLowerCase();
        if (!resp.ok || !resp.body || !ctype.includes("text/event-stream")) {
          if (typeof onEnd === "function") onEnd(resp.status);
          return;
        }
        const reader = resp.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buf = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          let idx;
          while ((idx = buf.indexOf("\n\n")) >= 0) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            let evName = "message";
            const dataLines = [];
            for (const line of frame.split("\n")) {
              if (line.startsWith("event:")) evName = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
            }
            if (dataLines.length && typeof onEvent === "function") {
              try {
                onEvent(evName, JSON.parse(dataLines.join("\n")));
              } catch (e) {}
            }
          }
        }
        if (typeof onEnd === "function") onEnd(200);
      })
      .catch(() => {
        if (typeof onEnd === "function") onEnd(0);
      });

    return {
      abort() {
        try {
          if (ctrl) ctrl.abort();
        } catch (e) {}
      },
    };
  }

  return {
    PRODUCTION_BASE,
    normalizeBase,
    isNativeCapacitor,
    shouldUseLocalProxy,
    normalizeAccountServices,
    mergeHybridServices,
    normalizeOrders,
    mergeUserBalance,
    extractPhpServiceReport,
    extractDhruErrorMessage,
    isAccessDenialError,
    buildDhruParametersXml,
    md5Hex,
    resolveAvatarUrl,
    buildFallbackAvatarUrl,
    login,
    verifyOtp,
    registerRequest,
    registerVerify,
    logout,
    me,
    avatar,
    depositGateways,
    createDeposit,
    depositStatus,
    streamDepositStatus,
    services,
    orders,
    notifications,
    placeCheck,
    pollOrder,
    biometricChallenge,
    biometricRegister,
    biometricVerify,
    biometricRevoke,
    requestAccountDeletion,
  };
});
