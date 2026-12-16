const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createAppServer,
  resolveAllowedBase,
  normalizeAccountServices,
} = require("../src/server");
const { luhnCheckDigit } = require("../public/js/identifier");
const ApiClient = require("../public/js/api-client");
const { build, readPngColorType } = require("../scripts/build-appstore");
const path = require("path");
const fs = require("fs");

async function withServer(options, fn) {
  const opts = typeof options === "function" ? {} : options;
  const callback = typeof options === "function" ? options : fn;
  const server = createAppServer(opts);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await callback(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("resolveAllowedBase enforces strict www.gsmunlock247.com production allowlist", () => {
  assert.equal(resolveAllowedBase("https://www.gsmunlock247.com/"), "https://www.gsmunlock247.com");
  assert.equal(
    resolveAllowedBase("http://localhost/mycode-base/iunlockteam"),
    "https://www.gsmunlock247.com",
  );
  assert.equal(
    resolveAllowedBase("http://127.0.0.1/mycode-base/iunlockteam"),
    "https://www.gsmunlock247.com",
  );
  assert.equal(resolveAllowedBase("https://evil.example.com"), "https://www.gsmunlock247.com");
});

test("normalizeAccountServices normalizes array and getlist map catalogs with user-group prices", () => {
  const fromArray = normalizeAccountServices([
    {
      id: 9,
      name: "Apple Warranty Check by SN",
      price: "0.05",
      service_type: "IMEI",
      group_name: "Apple IMEI Checker",
      time: "Instant",
    },
    {
      id: 298,
      name: "Check Apple iCloud On/Off",
      price: "0.00",
      service_type: "IMEI",
      group_name: "Free Check",
      time: "Instant",
    },
  ]);
  assert.equal(fromArray.flat.length, 2);
  assert.equal(fromArray.flat[0].price, 0.05);
  assert.equal(fromArray.flat[1].free, true);
  assert.equal(fromArray.groups.length, 2);

  const fromMap = normalizeAccountServices({
    30: { service: 30, name: "Carrier + SIM-Lock", price: 0.12, is_rented: false, time: "1-5s" },
    55: { service: 55, name: "Model + Color + Storage", price: 0.08, is_rented: true, time: "Instant" },
  });
  assert.equal(fromMap.flat.length, 2);
  assert.equal(fromMap.flat[0].priceText, "0.12");
  assert.equal(fromMap.flat[1].price, 0);
  assert.equal(fromMap.flat[1].isRented, true);
});

test("server serves iUnlock Service UI, circular PWA icons, and rejects unauthenticated /api/check", async () => {
  await withServer(async (baseUrl) => {
    const home = await fetch(`${baseUrl}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /GsmUnlock247/);
    assert.doesNotMatch(html, /69 Check/);

    const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.name, "GsmUnlock247");
    assert.ok(manifest.icons.some((icon) => icon.src.includes("icon-circle-512.png")));

    for (const assetPath of [
      "/assets/favicon.ico",
      "/assets/logo-circle-dark.png",
      "/assets/logo-circle-light.png",
      "/assets/icon-circle-192.png",
      "/assets/icon-circle-512.png",
      "/assets/apple-touch-icon.png",
    ]) {
      const assetRes = await fetch(`${baseUrl}${assetPath}`);
      assert.equal(assetRes.status, 200, `Expected ${assetPath} to return 200`);
    }

    const removedCatalog = await fetch(`${baseUrl}/api/catalog`);
    assert.equal(removedCatalog.status, 404);

    const validImei = "35355177480034" + luhnCheckDigit("35355177480034");
    const unauthCheck = await fetch(`${baseUrl}/api/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: validImei, serviceId: 9 }),
    });
    assert.equal(unauthCheck.status, 401);
    const unauthJson = await unauthCheck.json();
    assert.equal(unauthJson.requireAuth, true);
  });
});

test("authenticated flow syncs group prices, deducts user credit per order, and supports getlist fallback", async () => {
  let balance = 25.0;
  let lastOrderPayload = null;
  let forceGetlistFallback = false;

  const mockRemote = async (url, req = {}) => {
    if (url.endsWith("/api/desktop/login")) {
      return {
        status: 200,
        data: {
          success: true,
          token: "tok-demo-123",
          user: {
            id: 42,
            username: "reseller01",
            role: "Reseller",
            balance: balance.toFixed(2),
            api_key: "php-api-key-42",
          },
        },
      };
    }
    if (url.endsWith("/api/desktop/me")) {
      return {
        status: 200,
        data: {
          success: true,
          user: {
            id: 42,
            username: "reseller01",
            role: "Reseller",
            balance: balance.toFixed(2),
            api_key: "php-api-key-42",
          },
        },
      };
    }
    if (url.endsWith("/api/desktop/services")) {
      if (forceGetlistFallback) {
        return { status: 404, data: { success: false, message: "Not found" } };
      }
      return {
        status: 200,
        data: {
          success: true,
          data: [
            {
              id: 9,
              name: "Apple Warranty Check by SN",
              price: "0.05",
              service_type: "IMEI",
              group_name: "Apple IMEI Checker",
              time: "Instant",
              inputs: [],
            },
            {
              id: 298,
              name: "FMI On/Off Status",
              price: "0.02",
              service_type: "IMEI",
              group_name: "Apple IMEI Checker",
              time: "Instant",
              inputs: [],
            },
          ],
        },
      };
    }
    if (url.endsWith("/api/servicelist")) {
      assert.equal(req.body.accountinfo, "servicelist");
      assert.equal(req.body.key, "php-api-key-42");
      return {
        status: 200,
        data: {
          success: true,
          object: {
            9: { service: 9, name: "Apple Warranty Check by SN", price: 0.05, time: "Instant" },
          },
        },
      };
    }
    if (url.endsWith("/api/desktop/order")) {
      lastOrderPayload = req.body;
      balance = Number((balance - 0.05).toFixed(2));
      return {
        status: 200,
        data: {
          success: true,
          order_id: 901,
          status: "Completed",
          service_comments: "Model: iPhone 15 Pro Max\nFind My iPhone: OFF\nSIM-Lock: Unlocked",
        },
      };
    }
    if (url.endsWith("/api/desktop/orders")) {
      return {
        status: 200,
        data: {
          success: true,
          data: [
            {
              order_id: 901,
              imei: lastOrderPayload ? lastOrderPayload.imei : "",
              service_name: "Apple Warranty Check by SN",
              price: "0.05",
              status: "Completed",
              result: "Model: iPhone 15 Pro Max\nFind My iPhone: OFF\nSIM-Lock: Unlocked",
              created_at: "2026-11-14 17:00:00",
            },
          ],
        },
      };
    }
    throw new Error(`Unexpected upstream call: ${url}`);
  };

  await withServer({ remoteRequest: mockRemote }, async (baseUrl) => {
    const loginRes = await fetch(`${baseUrl}/api/account/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "reseller01", password: "secret" }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    assert.equal(loginJson.token, "tok-demo-123");
    assert.equal(loginJson.user.role, "Reseller");

    const svcRes = await fetch(`${baseUrl}/api/account/services`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "tok-demo-123", apiKey: "php-api-key-42" }),
    });
    assert.equal(svcRes.status, 200);
    const svcJson = await svcRes.json();
    assert.equal(svcJson.services.length, 2);
    assert.equal(svcJson.services[0].price, 0.05);

    const validImei = "35355177480034" + luhnCheckDigit("35355177480034");
    const badCheck = await fetch(`${baseUrl}/api/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "tok-demo-123", identifier: "123456789012345", serviceId: 9 }),
    });
    assert.equal(badCheck.status, 400);

    const goodCheck = await fetch(`${baseUrl}/api/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: "tok-demo-123",
        identifier: validImei,
        serviceId: 9,
        serviceName: "Apple Warranty Check by SN",
        servicePrice: 0.05,
      }),
    });
    assert.equal(goodCheck.status, 200);
    const goodJson = await goodCheck.json();
    assert.equal(goodJson.ok, true);
    assert.equal(goodJson.orderId, 901);
    assert.equal(goodJson.chargedPrice, 0.05);
    assert.equal(goodJson.user.balance, "24.95");
    assert.equal(goodJson.parsed.verdict.tone, "clear");

    const pollRes = await fetch(`${baseUrl}/api/orders/poll`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "tok-demo-123", orderId: 901 }),
    });
    assert.equal(pollRes.status, 200);
    const pollJson = await pollRes.json();
    assert.equal(pollJson.status, "Completed");
    assert.equal(pollJson.user.balance, "24.95");

    const ordersRes = await fetch(`${baseUrl}/api/account/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "tok-demo-123" }),
    });
    assert.equal(ordersRes.status, 200);
    const ordersJson = await ordersRes.json();
    assert.equal(ordersJson.orders.length, 1);
    assert.equal(ordersJson.orders[0].priceText, "0.05");

    forceGetlistFallback = true;
    const fallbackRes = await fetch(`${baseUrl}/api/account/services`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "tok-demo-123", apiKey: "php-api-key-42" }),
    });
    assert.equal(fallbackRes.status, 200);
    const fallbackJson = await fallbackRes.json();
    assert.equal(fallbackJson.source, "getlist");
    assert.equal(fallbackJson.services[0].id, 9);
  });
});

test("App Store build pipeline compiles dist/ and satisfies Apple Store compliance rules", () => {
  build();

  const distHtml = fs.readFileSync(path.join(__dirname, "..", "dist", "index.html"), "utf8");
  assert.doesNotMatch(distHtml, /class="status"/);
  assert.doesNotMatch(distHtml, /client\/deposit/i);
  assert.doesNotMatch(distHtml, /Local XAMPP/i);
  assert.doesNotMatch(distHtml, /69 Check/i);
  assert.match(distHtml, /deleteAccountModal/);
  assert.match(distHtml, /legalModal/);
  assert.match(distHtml, /localToolModal/);

  const icon1024 = readPngColorType(
    path.join(__dirname, "..", "ios", "App", "App", "Assets.xcassets", "AppIcon.appiconset", "AppIcon-1024.png"),
  );
  assert.equal(icon1024.width, 1024);
  assert.equal(icon1024.height, 1024);
  assert.equal(icon1024.colorType, 2);

  assert.equal(ApiClient.normalizeBase("https://evil.example"), "https://www.gsmunlock247.com");
  assert.equal(ApiClient.normalizeBase("https://www.gsmunlock247.com/"), "https://www.gsmunlock247.com");
});

test("upstream AggregateError produces descriptive 502 message instead of generic fallback", async () => {
  await withServer(
    {
      remoteRequest: async () => {
        throw new AggregateError([new Error("connect ECONNREFUSED 127.0.0.1:80")], "");
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "haidang", password: "secret" }),
      });
      assert.equal(res.status, 502);
      const data = await res.json();
      assert.equal(data.ok, false);
      assert.match(data.message, /ECONNREFUSED/);
      assert.notEqual(data.message, "Unable to reach upstream server");
    },
  );
});

test("normalizeAccountServices preserves 3-6 decimal getlist prices, inputs, and isRent", () => {
  const desktopList = [
    {
      id: 293,
      name: "Check Knox Guard On/Off S1",
      group: "Samsung Checker",
      delivery: "Instant",
      price: "0.11",
      inputs: [{ name: "IMEI/SN", type: "text" }],
    },
    {
      id: 410,
      name: "Ramdisk Activation",
      group: "Bypass Tools",
      delivery: "1-5 min",
      price: "0.00",
      inputs: [
        { name: "Serial", type: "text" },
        { name: "ECID", type: "text" },
        { name: "Model", type: "select", options: ["iPhone X", "iPhone 8"] },
      ],
    },
    {
      id: 901,
      name: "Monthly API Server Rent",
      group: "Server Service",
      delivery: "Instant",
      price: "12.50",
      service_type: "RENT",
      inputs: [],
    },
  ];
  const getlistRaw = [
    { service_id: 293, name: "Check Knox Guard On/Off S1", price: 0.105, time: "Instant" },
    { service_id: 410, name: "Ramdisk Activation", price: 0.004, time: "1-5 min" },
  ];

  const out = normalizeAccountServices(desktopList, getlistRaw);
  const knox = out.flat.find((s) => s.id === 293);
  const ramdisk = out.flat.find((s) => s.id === 410);
  const rent = out.flat.find((s) => s.id === 901);

  assert.equal(knox.price, 0.105);
  assert.equal(knox.inputs[0].name, "IMEI/SN");
  assert.equal(ramdisk.price, 0.004);
  assert.equal(ramdisk.inputs.length, 3);
  assert.deepEqual(ramdisk.inputs[2].options, ["iPhone X", "iPhone 8"]);
  assert.equal(rent.isRent, true);
  assert.equal(ramdisk.priceText, "0.004");
  assert.equal(knox.priceText, "0.105");
});

test("/api/account/services merges exact getlist decimals and /api/check handles isRent and chargedPrice", async () => {
  let currentBal = 10.0;
  let lastOrderPayload = null;
  await withServer(
    {
      remoteRequest: async (url, init) => {
        if (url.endsWith("/api/desktop/services")) {
          return {
            status: 200,
            data: {
              success: true,
              data: [
                { id: 293, name: "Check Knox Guard On/Off S1", group_name: "Samsung", price: "0.02", inputs: [{ name: "IMEI/SN" }] },
                { id: 901, name: "Server Access Rent", group_name: "Rent", price: "1.25", service_type: "RENT", inputs: [] },
              ],
            },
          };
        }
        if (url.includes("/api/servicelist")) {
          return {
            status: 200,
            data: {
              success: true,
              object: [
                { service_id: 293, name: "Check Knox Guard On/Off S1", price: 0.015 },
              ],
            },
          };
        }
        if (url.endsWith("/api/desktop/order")) {
          lastOrderPayload = (init && init.body) || {};
          const cost = Number(lastOrderPayload.service_id) === 901 ? 1.25 : 0.015;
          currentBal = Number((currentBal - cost).toFixed(4));
          return {
            status: 200,
            data: {
              success: true,
              order_id: 778899,
              status: "Completed",
              price: cost,
              service_comments: "Order active",
            },
          };
        }
        if (url.endsWith("/api/desktop/me")) {
          return {
            status: 200,
            data: {
              success: true,
              user: { id: 1, username: "haidang", role: "VIP", balance: currentBal },
            },
          };
        }
        return { status: 404, data: {} };
      },
    },
    async (baseUrl) => {
      const svcRes = await fetch(`${baseUrl}/api/account/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok_abc", apiKey: "key_123" }),
      });
      assert.equal(svcRes.status, 200);
      const svcData = await svcRes.json();
      const knox = svcData.services.find((s) => s.id === 293);
      const rent = svcData.services.find((s) => s.id === 901);
      assert.equal(knox.price, 0.015);
      assert.equal(rent.isRent, true);

      const imei = "35118406718575" + luhnCheckDigit("35118406718575");
      const knoxCheck = await fetch(`${baseUrl}/api/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_abc",
          serviceId: 293,
          identifier: imei,
          beforeBalance: 10.0,
        }),
      });
      assert.equal(knoxCheck.status, 200);
      const knoxOut = await knoxCheck.json();
      assert.equal(knoxOut.ok, true);
      assert.equal(knoxOut.chargedPrice, 0.015);

      const rentCheck = await fetch(`${baseUrl}/api/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_abc",
          serviceId: 901,
          isRent: true,
          identifier: "",
          beforeBalance: 9.985,
        }),
      });
      assert.equal(rentCheck.status, 200);
      const rentOut = await rentCheck.json();
      assert.equal(rentOut.ok, true);
      assert.equal(rentOut.chargedPrice, 1.25);
      assert.equal(lastOrderPayload.service_id, 901);
    },
  );
});

test("/api/account/register/request and /api/account/register/verify forward registration OTP flow", async () => {
  let reqBody = null;
  let verifyBody = null;
  await withServer(
    {
      remoteRequest: async (url, init) => {
        if (url.endsWith("/api/desktop/register/request")) {
          reqBody = (init && init.body) || {};
          return {
            status: 200,
            data: {
              success: true,
              message: `OTP sent to ${reqBody.email}`,
              email: reqBody.email,
            },
          };
        }
        if (url.endsWith("/api/desktop/register/verify")) {
          verifyBody = (init && init.body) || {};
          return {
            status: 200,
            data: {
              success: true,
              token: "tok_new_reg_123",
              user: { id: 9, username: "newmember", email: verifyBody.email, role: "User", balance: "0.000" },
            },
          };
        }
        return { status: 404, data: { success: false } };
      },
    },
    async (baseUrl) => {
      const r1 = await fetch(`${baseUrl}/api/account/register/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "newmember",
          email: "new@example.com",
          password: "secretpassword",
          currency: "usd",
        }),
      });
      assert.equal(r1.status, 200);
      const d1 = await r1.json();
      assert.equal(d1.success, true);
      assert.equal(reqBody.currency, "USD");

      const r2 = await fetch(`${baseUrl}/api/account/register/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "new@example.com", otp: "ABCD1234" }),
      });
      assert.equal(r2.status, 200);
      const d2 = await r2.json();
      assert.equal(d2.success, true);
      assert.equal(d2.token, "tok_new_reg_123");
      assert.equal(verifyBody.device_name, "iUnlock Service");
    },
  );
});

test("/api/account/me sets Cache-Control no-store and merges exact /api/balance decimals & OverDue fields", async () => {
  await withServer(
    {
      remoteRequest: async (url, init) => {
        if (url.endsWith("/api/desktop/me")) {
          assert.equal(init.headers["Cache-Control"], "no-store");
          return {
            status: 200,
            data: {
              success: true,
              user: {
                id: 196,
                username: "haidang",
                role: "VIP",
                balance: "105.784",
                overdue_debt: "0.000",
                overdue_remain: "50.000",
                api_key: "php_key_haidang",
              },
            },
          };
        }
        if (url.endsWith("/api/balance")) {
          assert.equal(init.body.accountinfo, "balance");
          assert.equal(init.body.key, "php_key_haidang");
          return {
            status: 200,
            data: {
              success: true,
              object: {
                account_type: "paid+overdue",
                paid_balance: 105.7844,
                account_balance: 155.7844,
                over_due_remaining: 50,
                over_due_debt: 0,
                over_due_limit: 50,
                unpaid_spendable: 50,
              },
            },
          };
        }
        return { status: 404, data: { success: false } };
      },
    },
    async (baseUrl) => {
      const meRes = await fetch(`${baseUrl}/api/account/me`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok_haidang" }),
      });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.headers.get("cache-control"), "no-store");
      const meJson = await meRes.json();
      assert.equal(meJson.success, true);
      assert.equal(meJson.user.balance, "105.7844");
      assert.equal(meJson.user.paid_balance, 105.7844);
      assert.equal(meJson.user.account_balance, 155.7844);
      assert.equal(meJson.user.over_due_remaining, 50);
    },
  );
});

test("Hybrid catalog & order execution routes Check via PHP API and Server/Remote via DHRU API", async () => {
  let phpOrderBody = null;
  let dhruPlaceBody = null;
  let dhruPollBody = null;
  let denyPhpAndDhru = false;
  let desktopFallbackBody = null;

  await withServer(
    {
      remoteRequest: async (url, init) => {
        if (url.endsWith("/api/desktop/me")) {
          return {
            status: 200,
            data: {
              success: true,
              user: {
                id: 196,
                username: "haidang",
                role: "VIP",
                balance: "50.000",
                api_key: "php_key_haidang",
                dhru_api_key: "dhru_key_haidang",
              },
            },
          };
        }
        if (url.endsWith("/api/balance")) {
          return {
            status: 200,
            data: {
              success: true,
              object: { paid_balance: 49.9, account_balance: 49.9, over_due_remaining: 0 },
            },
          };
        }
        if (url.endsWith("/api/desktop/services")) {
          return { status: 503, data: { success: false, data: [] } };
        }
        if (url.endsWith("/api/servicelist")) {
          assert.equal(init.body.accountinfo, "servicelist");
          assert.equal(init.body.key, "php_key_haidang");
          return {
            status: 200,
            data: {
              success: true,
              object: {
                293: { service: 293, name: "Check Knox Guard ON/OFF S1", price: 0.1, time: "Instant" },
              },
            },
          };
        }
        if (url.endsWith("/api/service")) {
          phpOrderBody = init.body;
          if (denyPhpAndDhru) {
            return { status: 200, data: { success: false, status: false, error: "Access Denied" } };
          }
          return {
            status: 200,
            data: {
              success: true,
              status: true,
              order_id: 535301,
              imei: init.body.imei,
              object: {
                model: "Galaxy Z Fold7",
                modelName: "SM-F966U",
                knoxRegistered: "ON",
                knoxStatus: "Locked",
                knoxMessage: "Device locked due to inactivity in ELITE program.",
              },
            },
          };
        }
        if (url.endsWith("/api/dhru")) {
          assert.equal(init.body.username, "haidang");
          assert.equal(init.body.apiaccesskey, "dhru_key_haidang");
          if (init.body.action === "imeiservicelist") {
            return {
              status: 200,
              data: {
                SUCCESS: [
                  {
                    MESSAGE: "Service List",
                    LIST: {
                      "Remote Services": {
                        GROUPNAME: "Samsung Remote Services",
                        GROUPTYPE: "REMOTE",
                        SERVICES: {
                          410: {
                            SERVICEID: 410,
                            SERVICETYPE: "REMOTE",
                            SERVER: "1",
                            SERVICENAME: "Samsung FRP Remote Tool",
                            CREDIT: "12.5000",
                            TIME: "5-15 Minutes",
                            QNT: 1,
                            MINQNT: 1,
                            MAXQNT: 10,
                            "Requires.Custom": [
                              {
                                fieldname: "Email",
                                fieldtype: "email",
                                description: "Support contact email",
                                required: "on",
                              },
                            ],
                          },
                          9000293: {
                            SERVICEID: 9000293,
                            SERVICETYPE: "IMEI",
                            SERVER: "0",
                            SERVICENAME: "Check Knox Guard ON/OFF S1",
                            CREDIT: "0.1000",
                            TIME: "Instant",
                          },
                        },
                      },
                    },
                  },
                ],
              },
            };
          }
          if (init.body.action === "placeimeiorder") {
            dhruPlaceBody = init.body;
            if (denyPhpAndDhru) {
              return { status: 200, data: { ERROR: [{ MESSAGE: "Access Denied" }] } };
            }
            return {
              status: 200,
              data: { SUCCESS: [{ MESSAGE: "Order received", REFERENCEID: "8802" }] },
            };
          }
          if (init.body.action === "getimeiorder") {
            dhruPollBody = init.body;
            return {
              status: 200,
              data: {
                SUCCESS: [{ STATUS: 4, CODE: "Status: Completed\nUnlock Token: FRP-OK-9921" }],
              },
            };
          }
        }
        if (url.endsWith("/api/desktop/order")) {
          desktopFallbackBody = init.body;
          return {
            status: 200,
            data: { success: true, order_id: 9999, status: "Completed", service_comments: "Model: Fallback" },
          };
        }
        return { status: 404, data: { success: false } };
      },
    },
    async (baseUrl) => {
      const svcRes = await fetch(`${baseUrl}/api/account/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_h",
          username: "haidang",
          apiKey: "php_key_haidang",
          dhruKey: "dhru_key_haidang",
        }),
      });
      assert.equal(svcRes.status, 200);
      const svcJson = await svcRes.json();
      assert.equal(svcJson.source, "php+dhru");
      assert.equal(svcJson.services.length, 2);

      const phpSvc = svcJson.services.find((s) => s.id === 293);
      const dhruSvc = svcJson.services.find((s) => s.id === 410);
      assert.equal(phpSvc.apiSource, "php");
      assert.equal(dhruSvc.apiSource, "dhru");
      assert.equal(dhruSvc.serviceType, "REMOTE");
      assert.deepEqual(
        dhruSvc.inputs.map((i) => i.name),
        ["Email", "QNT"],
      );

      const validImei = "35432943557402" + luhnCheckDigit("35432943557402");
      const checkRes = await fetch(`${baseUrl}/api/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_h",
          username: "haidang",
          apiKey: "php_key_haidang",
          apiSource: "php",
          serviceId: 293,
          phpServiceCode: 293,
          serviceName: "Check Knox Guard ON/OFF S1",
          servicePrice: 0.1,
          identifier: validImei,
        }),
      });
      assert.equal(checkRes.status, 200);
      const checkJson = await checkRes.json();
      assert.equal(checkJson.ok, true);
      assert.equal(checkJson.apiSource, "php");
      assert.equal(checkJson.orderId, 535301);
      assert.equal(phpOrderBody.service, "293");
      assert.equal(checkJson.parsed.deviceTitle, "Galaxy Z Fold7");

      const srvRes = await fetch(`${baseUrl}/api/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_h",
          username: "haidang",
          dhruKey: "dhru_key_haidang",
          apiSource: "dhru",
          serviceId: 410,
          dhruServiceId: 410,
          serviceName: "Samsung FRP Remote Tool",
          servicePrice: 12.5,
          identifier: "tech@example.com",
          qnt: 2,
          customInputs: { Email: "tech@example.com", QNT: "2" },
        }),
      });
      assert.equal(srvRes.status, 200);
      const srvJson = await srvRes.json();
      assert.equal(srvJson.ok, true);
      assert.equal(srvJson.apiSource, "dhru");
      assert.equal(srvJson.orderId, 8802);
      assert.match(dhruPlaceBody.parameters, /<ID>410<\/ID>/);
      assert.match(dhruPlaceBody.parameters, /<QNT>2<\/QNT>/);
      const cfMatch = dhruPlaceBody.parameters.match(/<CUSTOMFIELD>([^<]+)<\/CUSTOMFIELD>/);
      assert.ok(cfMatch);
      assert.deepEqual(JSON.parse(Buffer.from(cfMatch[1], "base64").toString("utf8")), { Email: "tech@example.com" });

      const pollRes = await fetch(`${baseUrl}/api/orders/poll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_h",
          orderId: 8802,
          apiSource: "dhru",
          username: "haidang",
          dhruKey: "dhru_key_haidang",
        }),
      });
      assert.equal(pollRes.status, 200);
      const pollJson = await pollRes.json();
      assert.equal(pollJson.status, "Completed");
      assert.match(dhruPollBody.parameters, /<ID>8802<\/ID>/);
      assert.match(pollJson.rawReport, /FRP-OK-9921/);

      denyPhpAndDhru = true;
      const fbRes = await fetch(`${baseUrl}/api/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_h",
          username: "haidang",
          apiKey: "php_key_haidang",
          apiSource: "php",
          serviceId: 293,
          identifier: validImei,
        }),
      });
      assert.equal(fbRes.status, 200);
      const fbJson = await fbRes.json();
      assert.equal(fbJson.orderId, 9999);
      assert.equal(desktopFallbackBody.service_id, 293);
    },
  );
});

test("biometric Face ID endpoints proxy strictly to www.gsmunlock247.com and handle DHRU rejection", async () => {
  const seenUrls = [];
  await withServer(
    {
      remoteRequest: async (targetUrl, opts = {}) => {
        seenUrls.push(targetUrl);
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/biometric/register") {
          return {
            status: 200,
            data: { success: true, credential_id: opts.body.credential_id },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/biometric/challenge") {
          return {
            status: 200,
            data: {
              success: true,
              challenge_id: "ch_1",
              challenge: "abc123nonce",
              allow_credentials: ["cred_iphone_1"],
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/biometric/verify") {
          return {
            status: 200,
            data: {
              success: true,
              token: "tok_bio_ok",
              user: { id: 1, username: "haidang", balance: "105.00" },
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/dhru") {
          return {
            status: 200,
            data: {
              SUCCESS: [{ STATUS: 3, COMMENT: "Invalid device lock state (Refunded)" }],
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/me") {
          return {
            status: 200,
            data: { success: true, user: { id: 1, username: "haidang", balance: "105.00" } },
          };
        }
        return { status: 404, data: {} };
      },
    },
    async (baseUrl) => {
      const regRes = await fetch(`${baseUrl}/api/account/biometric/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serverBase: "http://localhost/mycode-base/iunlockteam",
          token: "tok_h",
          credentialId: "cred_iphone_1",
          publicKey: "PEM_KEY",
          deviceName: "iPhone 16 Pro",
        }),
      });
      assert.equal(regRes.status, 200);
      assert.equal((await regRes.json()).credential_id, "cred_iphone_1");

      const chalRes = await fetch(`${baseUrl}/api/account/biometric/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "haidang" }),
      });
      assert.equal((await chalRes.json()).challenge_id, "ch_1");

      const verRes = await fetch(`${baseUrl}/api/account/biometric/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: "ch_1",
          credentialId: "cred_iphone_1",
          signature: "sig_b64u",
        }),
      });
      const verJson = await verRes.json();
      assert.equal(verJson.success, true);
      assert.equal(verJson.token, "tok_bio_ok");

      const pollRej = await fetch(`${baseUrl}/api/orders/poll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_bio_ok",
          orderId: 9001,
          apiSource: "dhru",
          username: "haidang",
          dhruKey: "dhru_key",
        }),
      });
      const rejJson = await pollRej.json();
      assert.equal(rejJson.status, "Rejected");
      assert.match(rejJson.rawReport, /Refunded/);

      assert.ok(seenUrls.every((u) => u.startsWith("https://www.gsmunlock247.com/")));
    },
  );
});

test("/api/account/services rejects empty {} phpRaw when desktop/dhru fail with 503", async () => {
  await withServer(
    {
      remoteRequest: async (targetUrl) => {
        if (targetUrl === "https://www.gsmunlock247.com/api/servicelist") {
          return { status: 200, data: { success: true, object: {} } };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/services") {
          return { status: 503, data: { success: false, message: "Upstream busy" } };
        }
        return { status: 503, data: {} };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok_h", apiKey: "php_k1", dhruKey: "dhru_k1", username: "haidang" }),
      });
      assert.equal(res.status, 503);
      const data = await res.json();
      assert.equal(data.success, false);
    },
  );
});

test("/api/account/services preserves api_source=php on IP Guard denial and /api/check falls back to desktop", async () => {
  await withServer(
    {
      remoteRequest: async (targetUrl) => {
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/services") {
          return {
            status: 200,
            data: {
              success: true,
              data: [
                { id: 298, name: "FMI On/Off Status S2", price: "0.015", service_type: "IMEI", api_source: "php", group_name: "Apple IMEI Checker", time: "Instant" },
              ],
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/servicelist" || targetUrl === "https://www.gsmunlock247.com/api/service") {
          return { status: 200, data: { success: false, status: false, error: "Unauthorized - Blocked by IP Guard" } };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/dhru") {
          return {
            status: 200,
            data: {
              SUCCESS: [{ LIST: { Apple: { GROUPNAME: "Apple IMEI Checker", SERVICES: { "298": { SERVICEID: 298, SERVICENAME: "FMI On/Off Status S2", CREDIT: "0.015", TIME: "Instant", SERVICETYPE: "IMEI" } } } } }],
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/order") {
          return { status: 200, data: { success: true, order_id: 7711, price: "0.015", status: "Completed", result: "FMI: OFF" } };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/me") {
          return { status: 200, data: { success: true, user: { id: 1, username: "haidang", balance: "100.000", paid_balance: "100.000", account_balance: "100.000" } } };
        }
        return { status: 200, data: { success: true } };
      },
    },
    async (baseUrl) => {
      const svcRes = await fetch(`${baseUrl}/api/account/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok_h", apiKey: "php_k1", dhruKey: "dhru_k1", username: "haidang" }),
      });
      const svcJson = await svcRes.json();
      assert.equal(svcJson.success, true);
      assert.equal(svcJson.services[0].apiSource, "php");

      const chkRes = await fetch(`${baseUrl}/api/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: "tok_h",
          apiKey: "php_k1",
          apiSource: "php",
          serviceId: 298,
          desktopServiceId: 298,
          identifier: "354329435574020",
        }),
      });
      assert.equal(chkRes.status, 200);
      const chkJson = await chkRes.json();
      assert.equal(chkJson.orderId, 7711);
      assert.equal(chkJson.chargedPrice, 0.015);
    },
  );
});

test("server locks test host and port strictly to 127.0.0.1:4173", () => {
  const serverMod = require("../src/server");
  assert.equal(serverMod.FIXED_HOST, "127.0.0.1");
  assert.equal(serverMod.FIXED_PORT, 4173);
});

test("ApiClient md5Hex, resolveAvatarUrl, and buildFallbackAvatarUrl mirror GsmUnlock247 avatar logic", () => {
  assert.equal(ApiClient.md5Hex("test@example.com"), "55502f40dc8b7c769880b10874abc9d0");
  assert.equal(
    ApiClient.resolveAvatarUrl("https://www.gsmunlock247.com", "uploads/avatars/u1.png"),
    "https://www.gsmunlock247.com/uploads/avatars/u1.png",
  );
  assert.equal(
    ApiClient.resolveAvatarUrl("https://www.gsmunlock247.com", "https://cdn.example.com/a.jpg"),
    "https://cdn.example.com/a.jpg",
  );
  assert.equal(
    ApiClient.buildFallbackAvatarUrl("https://www.gsmunlock247.com", { email: " Test@Example.com ", username: "haidang" }),
    "https://www.gravatar.com/avatar/55502f40dc8b7c769880b10874abc9d0?s=200&d=identicon",
  );
  assert.equal(
    ApiClient.buildFallbackAvatarUrl("https://www.gsmunlock247.com", { username: "haidang" }),
    "https://ui-avatars.com/api/?name=haidang&background=252d3d&color=f59e0b&bold=true",
  );
});

test("/api/account/avatar resolves iunlockteam /auth/avatar JSON and falls back cleanly on Cloudflare 403", async () => {
  await withServer(
    {
      remoteRequest: async (targetUrl) => {
        if (targetUrl.startsWith("https://www.gsmunlock247.com/auth/avatar")) {
          return {
            status: 200,
            data: {
              success: true,
              role: "customer",
              username: "haidang",
              display_name: "haidang",
              avatar_url: "uploads/avatars/u1.png",
            },
          };
        }
        return { status: 404, data: { success: false } };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account/avatar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "haidang", username: "haidang" }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.avatar_url, "https://www.gsmunlock247.com/uploads/avatars/u1.png");
    },
  );

  await withServer(
    {
      remoteRequest: async (targetUrl) => {
        if (targetUrl.startsWith("https://www.gsmunlock247.com/api/desktop/avatar")) {
          return { status: 404, data: { success: false } };
        }
        if (targetUrl.startsWith("https://www.gsmunlock247.com/auth/avatar")) {
          return {
            status: 403,
            data: { success: false, message: "Upstream returned non-JSON (HTTP 403)" },
          };
        }
        return { status: 404, data: { success: false } };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account/avatar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: "haidang",
          username: "haidang",
          email: "test@example.com",
        }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(
        data.avatar_url,
        "https://www.gravatar.com/avatar/55502f40dc8b7c769880b10874abc9d0?s=200&d=identicon",
      );
    },
  );
});

test("/api/deposit/* proxies iunlockteam /api/desktop/gateways, create, status and strips redirect_url", async () => {
  const calls = [];
  await withServer(
    {
      remoteRequest: async (targetUrl, init = {}) => {
        calls.push({ targetUrl, headers: init.headers, body: init.body });
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/gateways") {
          return {
            status: 200,
            data: {
              success: true,
              data: [
                { id: "pay2s_vietqr", name: "Pay2s VietQR Bank", currency: "VND", min_limit: 5, max_limit: 5000, charge: "0%" },
                { id: "usdt_trc20", name: "USDT TRC20", currency: "USDT", min_limit: 10, max_limit: 10000, charge: "0", wallet_address: "TTestWallet123" },
              ],
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/deposit/create") {
          return {
            status: 200,
            data: {
              success: true,
              invoice_id: "INV-9001",
              order_id: "DEP-9001",
              amount_usd: 20,
              amount_vnd: 520000,
              amount_vnd_fmt: "520,000 VND",
              memo: "IUT9001",
              status: "Unpaid",
              redirect_url: "https://www.gsmunlock247.com/client/deposit/INV-9001",
              vietqr: {
                bank_code: "MB",
                bank_name: "MB Bank",
                account_number: "0987654321",
                account_name: "NGUYEN HAI DANG",
                amount_vnd: 520000,
                memo: "IUT9001",
                qr_image: "https://img.vietqr.io/image/MB-0987654321-compact2.png",
              },
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/deposit/status/INV-9001") {
          return {
            status: 200,
            data: {
              success: true,
              invoice_id: "INV-9001",
              status: "Paid",
              paid: true,
              balance: 119.729,
              message: "Completed",
            },
          };
        }
        return { status: 404, data: { success: false } };
      },
    },
    async (baseUrl) => {
      const noTok = await fetch(`${baseUrl}/api/deposit/gateways`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(noTok.status, 401);

      const gwRes = await fetch(`${baseUrl}/api/deposit/gateways`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-123" }),
      });
      assert.equal(gwRes.status, 200);
      const gwData = await gwRes.json();
      assert.equal(gwData.success, true);
      assert.equal(gwData.data.length, 2);

      const badAmt = await fetch(`${baseUrl}/api/deposit/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-123", amount: 0, gateway: "pay2s_vietqr" }),
      });
      assert.equal(badAmt.status, 400);

      const crRes = await fetch(`${baseUrl}/api/deposit/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-123", amount: 20, gateway: "pay2s_vietqr" }),
      });
      assert.equal(crRes.status, 200);
      const crData = await crRes.json();
      assert.equal(crData.invoice_id, "INV-9001");
      assert.equal(crData.vietqr.account_number, "0987654321");
      assert.equal("redirect_url" in crData, false);

      const stRes = await fetch(`${baseUrl}/api/deposit/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-123", invoiceId: "INV-9001" }),
      });
      assert.equal(stRes.status, 200);
      const stData = await stRes.json();
      assert.equal(stData.paid, true);
      assert.equal(stData.balance, 119.729);
      assert.equal(calls[0].headers.Authorization, "Bearer tok-123");
    },
  );
});

test("/api/deposit/stream validates auth/invoice and emits deposit_paid vs ping SSE events", async () => {
  let paidMode = false;
  await withServer(
    {
      remoteRequest: async (targetUrl) => {
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/deposit/stream/807") {
          return paidMode
            ? {
                status: 200,
                data: {
                  success: true,
                  invoice_id: "807",
                  paid: true,
                  status: "Paid",
                  balance: 119.729,
                  notification: { title: "Top-up confirmed", body: "Credited $20.00" },
                },
              }
            : {
                status: 200,
                data: { success: true, invoice_id: "807", paid: false, status: "Unpaid" },
              };
        }
        return { status: 404, data: { success: false } };
      },
    },
    async (baseUrl) => {
      const noTok = await fetch(`${baseUrl}/api/deposit/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: "807" }),
      });
      assert.equal(noTok.status, 401);

      const noId = await fetch(`${baseUrl}/api/deposit/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-123" }),
      });
      assert.equal(noId.status, 400);

      const unpaidRes = await fetch(`${baseUrl}/api/deposit/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-123", invoiceId: "807" }),
      });
      assert.equal(unpaidRes.status, 200);
      assert.match(unpaidRes.headers.get("content-type") || "", /text\/event-stream/);
      const unpaidBody = await unpaidRes.text();
      assert.match(unpaidBody, /^event: ping\b/m);
      assert.match(unpaidBody, /"paid":false/);

      paidMode = true;
      const paidRes = await fetch(`${baseUrl}/api/deposit/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-123", invoiceId: "807" }),
      });
      assert.equal(paidRes.status, 200);
      const paidBody = await paidRes.text();
      assert.match(paidBody, /^event: deposit_paid\b/m);
      assert.match(paidBody, /"balance":119\.729/);
      assert.match(paidBody, /"Credited \$20\.00"/);
    },
  );
});

test("/api/account/notifications proxies /api/desktop/notifications and UI wires Notification Center", async () => {
  await withServer(
    {
      remoteRequest: async (targetUrl, opts = {}) => {
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/notifications") {
          assert.equal(opts.headers && opts.headers.authorization, "Bearer tok-notif-1");
          return {
            status: 200,
            data: {
              success: true,
              data: [
                {
                  id: 101,
                  title: "System Update",
                  message: "FMI Instant check is online",
                  type: "info",
                  created_at: "2026-11-15T10:00:00Z",
                },
              ],
            },
          };
        }
        return { status: 404, data: {} };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account/notifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serverBase: "https://www.gsmunlock247.com", token: "tok-notif-1" }),
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.equal(json.data.length, 1);
      assert.equal(json.data[0].title, "System Update");
    },
  );

  const html = fs.readFileSync(path.join(process.cwd(), "public", "index.html"), "utf8");
  const appJs = fs.readFileSync(path.join(process.cwd(), "public", "js", "app.js"), "utf8");
  const css = fs.readFileSync(path.join(process.cwd(), "public", "css", "app.css"), "utf8");

  assert.match(html, /id="homeNotifBtn"/);
  assert.match(html, /id="notifModal"/);
  assert.match(appJs, /ApiClient\.notifications/);
  assert.match(appJs, /openNotificationsModal/);
  assert.match(appJs, /markAllNotificationsRead/);
  assert.match(css, /\.notif-badge/);
  assert.match(css, /\.notif-item\.is-unread/);
});

test("/api/account/services returns empty catalog when /api/desktop/services has 0 enabled app services", async () => {
  await withServer(
    {
      remoteRequest: async (targetUrl) => {
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/services") {
          return { status: 200, data: { success: true, data: [] } };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/servicelist") {
          return {
            status: 200,
            data: { success: true, object: [{ service: 101, name: "Web PHP Only", price: "0.05" }] },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/dhru") {
          return {
            status: 200,
            data: {
              SUCCESS: [{ LIST: { "Group A": { SERVICES: { 202: { SERVICEID: 202, SERVICENAME: "Web DHRU Only", CREDIT: "1.00" } } } } }],
            },
          };
        }
        return { status: 404, data: {} };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-empty-app", apiKey: "php-key", dhruKey: "dhru-key", username: "haidang" }),
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.deepEqual(json.services, []);
      assert.deepEqual(json.groups, []);
    },
  );
});

test("/api/account/services does not collide referenceid with unrelated PHP service id", async () => {
  await withServer(
    {
      remoteRequest: async (targetUrl) => {
        if (targetUrl === "https://www.gsmunlock247.com/api/desktop/services") {
          return {
            status: 200,
            data: {
              success: true,
              data: [
                {
                  id: 500,
                  service_id: 500,
                  referenceid: 12,
                  name: "W2R Schematic Access",
                  group_name: "W2R Solutions Schematic",
                  service_type: "SERVER",
                  api_source: "dhru",
                  price: "5.00",
                  app_service_enabled: true,
                },
              ],
            },
          };
        }
        if (targetUrl === "https://www.gsmunlock247.com/api/servicelist") {
          return {
            status: 200,
            data: {
              success: true,
              object: [{ service: 12, name: "USA Blacklist/Barred Check us", price: "0.06" }],
            },
          };
        }
        return { status: 404, data: {} };
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "tok-ref-test", apiKey: "php-key", username: "haidang" }),
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.services.length, 1);
      assert.equal(json.services[0].id, 500);
      assert.equal(json.services[0].name, "W2R Schematic Access");
      assert.equal(json.services[0].group, "W2R Solutions Schematic");
    },
  );
});
