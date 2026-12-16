const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");

test("Capacitor iOS project includes custom Face ID plugin, controller, privacy manifest, scheme, and bundle ID", () => {
  const pbx = fs.readFileSync(path.join(ROOT, "ios", "App", "App.xcodeproj", "project.pbxproj"), "utf8");
  const mainStoryboard = fs.readFileSync(path.join(ROOT, "ios", "App", "App", "Base.lproj", "Main.storyboard"), "utf8");
  const appVc = fs.readFileSync(path.join(ROOT, "ios", "App", "App", "AppViewController.swift"), "utf8");
  const biometricSwift = fs.readFileSync(path.join(ROOT, "ios", "App", "App", "BiometricPlugin.swift"), "utf8");
  const ocrSwift = fs.readFileSync(path.join(ROOT, "ios", "App", "App", "ImeiOcrPlugin.swift"), "utf8");
  const scheme = fs.readFileSync(
    path.join(ROOT, "ios", "App", "App.xcodeproj", "xcshareddata", "xcschemes", "App.xcscheme"),
    "utf8"
  );
  const workflow = fs.readFileSync(path.join(ROOT, ".github", "workflows", "build-ios-ipa.yml"), "utf8");

  assert.match(pbx, /PRODUCT_BUNDLE_IDENTIFIER = com\.gsmunlock247\.app;/);
  assert.match(pbx, /BiometricPlugin\.swift in Sources/);
  assert.match(pbx, /AppViewController\.swift in Sources/);
  assert.match(pbx, /ImeiOcrPlugin\.swift in Sources/);
  assert.match(pbx, /PrivacyInfo\.xcprivacy in Resources/);
  assert.match(mainStoryboard, /customClass="AppViewController"/);
  assert.match(appVc, /bridge\?\.registerPluginInstance\(IUnlockBiometricPlugin\(\)\)/);
  assert.match(appVc, /bridge\?\.registerPluginInstance\(IUnlockImeiOcrPlugin\(\)\)/);
  assert.match(biometricSwift, /public let jsName = "IUnlockBiometric"/);
  assert.match(ocrSwift, /public let jsName = "IUnlockImeiOcr"/);
  assert.match(scheme, /BlueprintName = "App"/);
  assert.match(workflow, /xcodebuild/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
});

test("Result pill containment, Checking studio card, Settings scroll, and App Store compliance hardening", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");

  // Long service title wraps safely inside result pill without clipping across frame
  assert.match(html, /class="chip result-svc-chip" id="resultServicePill"/);
  assert.match(css, /\.chip\.result-svc-chip\s+\.chip-text/);
  assert.match(css, /-webkit-line-clamp:\s*2/);

  // Upgraded waiting/checking screen structure
  assert.match(html, /id="checkServiceName"/);
  assert.match(html, /id="checkElapsed"/);
  assert.match(html, /class="check-card"/);
  assert.match(css, /\.checking-stack/);

  // Settings pinned topbar + scroll container, sticky catalog tabs, full-bleed native iOS/iPad shell
  assert.match(html, /class="settings-scroll"/);
  assert.match(css, /html\.native-app #frame/);
  assert.match(css, /#histList,\s*\.settings-scroll/);

  // Guideline 5.1.1(v) in-app deletion without mailto, native export share sheet, and hidden PWA install inside .ipa
  assert.equal(html.includes("mailto:"), false);
  assert.equal(appJs.includes("mailto:"), false);
  assert.match(html, /id="confirmDeleteAccountBtn"/);
  assert.match(appJs, /async function shareOrDownloadBlob/);
  assert.match(appJs, /isNativeAppRuntime\(\)/);
});

test("Account modal uses unified summary table, short PHP/DHRU labels, and read-only keys with change icons", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");
  const i18nJs = fs.readFileSync(path.join(ROOT, "public", "js", "i18n.js"), "utf8");

  assert.match(html, /class="acct-summary-table" id="accSummaryTable"/);
  assert.doesNotMatch(html, /<div class="kv"><span id="accLblUser">/);
  assert.match(html, /id="accLblPhpKey"[^>]*>PHP API<\/label>/);
  assert.match(html, /id="accLblDhruKey"[^>]*>DHRU API<\/label>/);
  assert.match(html, /id="accPhpKeyInput"[^>]*\breadonly\b/);
  assert.match(html, /id="accDhruKeyInput"[^>]*\breadonly\b/);
  assert.match(html, /id="accPhpChangeBtn"/);
  assert.match(html, /id="accDhruChangeBtn"/);
  assert.match(html, /id="accApiActionBar"\s+hidden/);
  assert.match(css, /\.acct-api-input\[readonly\]/);
  assert.match(appJs, /function setAccountKeyEditMode/);
  assert.match(i18nJs, /accLblPhpKey:\s*"PHP API"/);
  assert.match(i18nJs, /accLblDhruKey:\s*"DHRU API"/);
});

test("User avatar renders across Home, Drawer, Settings, and Account modal via ApiClient.avatar", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");
  const apiJs = fs.readFileSync(path.join(ROOT, "public", "js", "api-client.js"), "utf8");

  assert.match(html, /id="homeUserAvatar"/);
  assert.match(html, /id="accModalAvatar"/);
  assert.match(html, /id="accModalSub"/);
  assert.match(html, /id="drawerAvatar"/);
  assert.match(html, /id="accIco"/);
  assert.match(css, /\.user-avatar\s*\{/);
  assert.match(css, /img\.avatar-img\s*\{/);
  assert.match(appJs, /async function syncUserAvatar/);
  assert.match(appJs, /function paintAllUserAvatars/);
  assert.match(appJs, /ApiClient\.avatar\(/);
  assert.match(apiJs, /async function avatar\(/);
  assert.match(apiJs, /function md5Hex\(/);
});

test("Home header places brand pill left, menu button right, and green online dot on avatar without LIVE chip", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");

  assert.match(html, /class="top home-top"/);
  assert.doesNotMatch(html, /id="topAccountChip"/);
  assert.match(html, /id="homeOnlineDot"/);
  assert.match(html, /class="top home-top">\s*<div class="home-brand-pill" id="homeBrandPill">[\s\S]*?<button[^>]*id="homeMenuBtn"/);
  assert.doesNotMatch(html, /class="hero home-hero"/);
  assert.match(css, /\.top\.home-top\s*\{/);
  assert.match(css, /\.home-brand-pill\s*\{/);
  assert.match(css, /\.avatar-online-dot\s*\{/);
  assert.doesNotMatch(appJs, /topAccountChip|topAccountText/);
  assert.match(appJs, /const showFieldLabel = fields\.length > 1;/);
});

test("Service sheet locks category bar for horizontal swipe and renames Order IMEI / Order Server / Server Order", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");
  const i18nJs = fs.readFileSync(path.join(ROOT, "public", "js", "i18n.js"), "utf8");

  assert.match(html, /id="catTabsWrap"/);
  assert.match(html, /id="catPrevBtn"/);
  assert.match(html, /id="catNextBtn"/);
  assert.match(css, /touch-action:\s*pan-x;/);
  assert.match(css, /\.sheet-card\s*\{[\s\S]*height:\s*min\(88%,\s*740px\);/);
  assert.match(appJs, /function initCatTabsSwipe/);
  assert.doesNotMatch(appJs, /groupNames\.slice\(0,\s*8\)/);
  assert.match(i18nJs, /catCheckPhp:\s*"Order IMEI"/);
  assert.match(i18nJs, /catServerDhru:\s*"Order Server"/);
  assert.match(i18nJs, /svcServerDhru:\s*"Server Order"/);
  assert.match(i18nJs, /svcCheckPhp:\s*"Order IMEI"/);
});

test("Home bottom dock replaces Instant App with Add Funds (#depositBtn) and live Deposit modal", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");
  const apiJs = fs.readFileSync(path.join(ROOT, "public", "js", "api-client.js"), "utf8");
  const i18nJs = fs.readFileSync(path.join(ROOT, "public", "js", "i18n.js"), "utf8");

  assert.doesNotMatch(html, /id="installAppFab"/);
  assert.match(html, /id="depositBtn"/);
  assert.match(html, /id="depositModal"/);
  assert.match(css, /\.hist-fab\.deposit\s*\{/);
  assert.match(css, /\.dep-loading\[hidden\]/);
  assert.match(css, /\.dep-qr-card\s*\{/);
  assert.match(css, /\.svc-inputs-wrap\s*\{[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(css, /\.field input\s*\{[\s\S]*width:\s*0;/);
  assert.match(css, /\.home-bottom\s*\{[\s\S]*flex-wrap:\s*wrap;/);
  assert.match(appJs, /function openDepositModal/);
  assert.match(appJs, /DEPOSIT_VND_RATE\s*=\s*25500/);
  assert.match(appJs, /gateway:\s*gw\.name\s*\|\|\s*gw\.id/);
  assert.doesNotMatch(appJs, /installAppFab|installFabIco/);
  assert.match(apiJs, /async function depositGateways/);
  assert.match(apiJs, /async function createDeposit/);
  assert.match(apiJs, /async function depositStatus/);
  assert.match(i18nJs, /lblAddFunds:\s*"Add Funds"/);
  assert.match(i18nJs, /lblAddFunds:\s*"Nạp tiền"/);
});

test("Handoff / Parser screen removes duplicate refresh button and hides mock order strips during manual parse", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");
  const i18nJs = fs.readFileSync(path.join(ROOT, "public", "js", "i18n.js"), "utf8");

  assert.doesNotMatch(html, /id="pollLiveBtn"/);
  assert.doesNotMatch(appJs, /pollLiveBtn/);
  assert.match(css, /\.handoff-box\[hidden\]/);
  assert.match(css, /\.sample-pills\s*\{[\s\S]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
  assert.match(appJs, /const isManualParse = !hasReport && !h\.orderId;/);
  assert.match(appJs, /if \(isManualParse\)/);
  assert.match(i18nJs, /parseTitle:\s*"Report Parser"/);
  assert.match(i18nJs, /parseTitle:\s*"Phân tích báo cáo"/);
});

test("Deposit payment state rejects Unpaid, renders server-driven QR/rows, and avoids GSM Pay BEP20 fallback", () => {
  const vm = require("node:vm");
  const css = fs.readFileSync(path.join(ROOT, "public", "css", "app.css"), "utf8");
  const appJs = fs.readFileSync(path.join(ROOT, "public", "js", "app.js"), "utf8");
  const apiJs = fs.readFileSync(path.join(ROOT, "public", "js", "api-client.js"), "utf8");
  const i18nJs = fs.readFileSync(path.join(ROOT, "public", "js", "i18n.js"), "utf8");

  assert.match(css, /\.dep-status-bar\.cancelled\b/);
  assert.match(css, /\.dep-order-actions\s*>\s*button\s*\{[\s\S]*margin-top:\s*0;[\s\S]*height:\s*44px;/);
  assert.match(apiJs, /function streamDepositStatus\b/);
  assert.match(i18nJs, /depStatusCancelled:\s*"Deposit order expired or cancelled\."/);
  assert.match(i18nJs, /depScanHintCheckout:/);
  assert.doesNotMatch(appJs, /\/paid\|completed\|success\/i/);

  const sliceBetween = (startNeedle, endNeedle) => {
    const start = appJs.indexOf(startNeedle);
    const end = appJs.indexOf(endNeedle, start);
    assert.ok(start >= 0 && end > start, `Missing slice ${startNeedle}..${endNeedle}`);
    return appJs.slice(start, end);
  };

  const sandbox = { t: (k) => k };
  vm.createContext(sandbox);
  vm.runInContext(
    sliceBetween("function isDepositOrderConfirmedPaid(data)", "async function applyDepositPaidConfirmation(data)") +
      "\n" +
      sliceBetween("function buildVietQrDepositRows(rows, order)", "function renderDepositOrderView()"),
    sandbox,
  );

  // Critical bug regression: "Unpaid" must NEVER trigger confirmed paid
  assert.equal(sandbox.isDepositOrderConfirmedPaid({ paid: false, status: "Unpaid" }), false);
  assert.equal(sandbox.isDepositOrderConfirmedPaid({ status: "Unpaid" }), false);
  assert.equal(sandbox.isDepositOrderConfirmedPaid({ status: "Pending" }), false);
  assert.equal(sandbox.isDepositOrderConfirmedPaid({ paid: false, status: "Paid" }), false);
  assert.equal(sandbox.isDepositOrderConfirmedPaid({ paid: true, status: "Paid" }), true);
  assert.equal(sandbox.isDepositOrderConfirmedPaid({ status: "Paid" }), true);
  assert.equal(sandbox.isDepositOrderCancelled({ status: "Cancelled" }), true);
  assert.equal(sandbox.isDepositOrderCancelled({ status: "Unpaid" }), false);

  // Server-driven QR & display_rows take priority
  const srvOut = sandbox.buildDepositRows(
    {
      invoice_id: "808",
      gateway: "Pay2s",
      qr_image: "https://img.vietqr.io/image/ACB-123-compact2.png",
      display_rows: [
        { label: "Order ID", value: "#808", copy: "808" },
        { label: "Bank", value: "ACB Bank", copy: "" },
        { label: "Amount (VND)", value: "255,000 VND", copy: "255000" },
      ],
    },
    { id: "Pay2s", name: "Pay2s", currency: "VND" },
  );
  assert.equal(srvOut.qrUrl, "https://img.vietqr.io/image/ACB-123-compact2.png");
  assert.equal(srvOut.rows.some((r) => r.label === "Bank" && r.value === "ACB Bank"), true);

  // Legacy fallback: GSM Pay (USD checkout gateway) must NOT show fake BEP20 wallet even if usdt object exists
  const gsmOut = sandbox.buildDepositRows(
    {
      order_id: "807",
      gateway: "GSM Pay",
      amount_usd: 10,
      usdt: { bep20_address: "0x065fc6a22fcf91b2ec83c097761b614491b86427" },
    },
    { id: "GSM Pay", name: "GSM Pay", currency: "USD" },
  );
  assert.equal(gsmOut.rows.some((r) => /BEP20|0x065fc6/i.test(String(r.value))), false);
});
