const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const I18n = require("../public/js/i18n");

test("EN, VI, and TH translation dictionaries have identical keys and non-empty strings", () => {
  const enKeys = Object.keys(I18n.DICT.en).sort();
  const viKeys = Object.keys(I18n.DICT.vi).sort();
  const thKeys = Object.keys(I18n.DICT.th).sort();
  assert.deepEqual(enKeys, viKeys);
  assert.deepEqual(enKeys, thKeys);
  assert.ok(enKeys.length >= 250, "Expected comprehensive dictionary coverage");

  for (const key of enKeys) {
    assert.ok(String(I18n.DICT.en[key]).trim().length > 0, `Empty EN string for key: ${key}`);
    assert.ok(String(I18n.DICT.vi[key]).trim().length > 0, `Empty VI string for key: ${key}`);
    assert.ok(String(I18n.DICT.th[key]).trim().length > 0, `Empty TH string for key: ${key}`);
  }
});

test("Every static t(...) key referenced in app.js exists in EN and VI dictionaries", () => {
  const appSrc = fs.readFileSync(path.join(__dirname, "..", "public", "js", "app.js"), "utf8");
  const enSet = new Set(Object.keys(I18n.DICT.en));
  const viSet = new Set(Object.keys(I18n.DICT.vi));
  const keysToVerify = new Set();

  // Extract balanced first argument of every t(...) call, including ternaries with function calls.
  for (const match of appSrc.matchAll(/\bt\(/g)) {
    let i = match.index + 2;
    let depth = 1;
    let inStr = null;
    let firstArgEnd = appSrc.length;
    for (; i < appSrc.length && depth > 0; i++) {
      const ch = appSrc[i];
      if (inStr) {
        if (ch === "\\") {
          i++;
          continue;
        }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        inStr = ch;
      } else if (ch === "(") {
        depth++;
      } else if (ch === ")") {
        depth--;
        if (depth === 0) firstArgEnd = i;
      } else if (ch === "," && depth === 1) {
        firstArgEnd = i;
        break;
      }
    }
    const firstArg = appSrc.slice(match.index + 2, firstArgEnd).trim();
    const direct = firstArg.match(/^["']([A-Za-z][A-Za-z0-9_]+)["']$/);
    if (direct) {
      keysToVerify.add(direct[1]);
      continue;
    }
    const ternary = firstArg.match(/\?\s*["']([A-Za-z][A-Za-z0-9_]+)["']\s*:\s*["']([A-Za-z][A-Za-z0-9_]+)["']$/);
    if (ternary) {
      keysToVerify.add(ternary[1]);
      keysToVerify.add(ternary[2]);
    }
  }

  assert.ok(keysToVerify.size >= 100, "Expected to extract >= 100 translation keys from app.js");
  for (const key of keysToVerify) {
    assert.ok(enSet.has(key), `Missing EN key in i18n.js for t(): ${key}`);
    assert.ok(viSet.has(key), `Missing VI key in i18n.js for t(): ${key}`);
  }
});

test("flagBadge renders circular vector SVG flags and translate interpolates placeholders", () => {
  const enFlag = I18n.flagBadge("en", 18);
  const viFlag = I18n.flagBadge("vi", 16);
  const thFlag = I18n.flagBadge("th", 16);
  assert.match(enFlag, /<span class="flag-circle flag-en"[^>]*><svg /);
  assert.match(viFlag, /<span class="flag-circle flag-vi"[^>]*><svg /);
  assert.match(thFlag, /<span class="flag-circle flag-th"[^>]*><svg /);
  assert.equal(enFlag.includes("clipPath"), false);
  assert.equal(viFlag.includes("clipPath"), false);
  assert.equal(thFlag.includes("clipPath"), false);

  assert.equal(I18n.normalizeLang("vi-VN"), "vi");
  assert.equal(I18n.normalizeLang("th-TH"), "th");
  assert.equal(I18n.normalizeLang("en-US"), "en");
  assert.equal(I18n.localizeDeliveryTime("1-5 Minutes", "th"), "1-5 นาที");
  assert.equal(I18n.localizeDeliveryTime("Minutes", "vi"), "phút");
  assert.equal(I18n.localizeFieldName("Username", "th"), "ชื่อผู้ใช้");
  assert.equal(I18n.localizeRole("User", "th"), "ผู้ใช้");
  assert.equal(I18n.localizeStatus("Completed", "th"), "สำเร็จ");
  assert.equal(I18n.translate("vi", "toastOrderPlacedPaid", { id: 535, price: "$0.10" }), "Đã đặt đơn #535 · -$0.10");
  assert.equal(I18n.translate("en", "toastOrderPlacedPaid", { id: 535, price: "$0.10" }), "Order #535 placed · -$0.10");
});

test("Menu renames and language switchers exist in index.html and sw.js caches i18n.js", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  const sw = fs.readFileSync(path.join(__dirname, "..", "public", "sw.js"), "utf8");

  assert.doesNotMatch(html, /id="drawerUtilityBtn"/);
  assert.doesNotMatch(html, /id="drawerInstallBtn"/);
  assert.doesNotMatch(html, /id="drawerGuideBtn"/);
  assert.doesNotMatch(html, /id="installAppCard"/);
  assert.equal(html.includes("IMEI / Serial Utility"), false);
  assert.equal(html.includes("App Icon / Install"), false);
  assert.match(html, /id="authLangBtn"/);
  assert.match(html, /id="authLangMenu"/);
  assert.match(html, /id="homeLangBtn"/);
  assert.match(html, /id="drawerLangSeg"/);
  assert.match(html, /id="favStrip"/);
  assert.match(html, /id="setLangList"/);
  assert.match(sw, /\/js\/i18n\.js/);
});

test("localizeServerMessage translates all Vietnamese backend errors to English cleanly", () => {
  assert.equal(
    I18n.localizeServerMessage("Tên đăng nhập hoặc mật khẩu không đúng.", "en"),
    "Invalid username or password."
  );
  assert.equal(
    I18n.localizeServerMessage("Tài khoản của bạn đã bị khóa.", "en"),
    "Your account has been suspended."
  );
  assert.equal(
    I18n.localizeServerMessage(
      "Mã OTP xác thực đã được gửi đến email demo@example.com. Vui lòng kiểm tra hộp thư (hoặc mục Spam).",
      "en"
    ),
    "Verification OTP sent to demo@example.com. Please check your inbox (or Spam folder)."
  );
  assert.equal(
    I18n.localizeServerMessage("Đặt lệnh thành công! Mã đơn: #9821", "en"),
    "Order placed successfully! Order #9821"
  );
  assert.equal(
    I18n.localizeServerMessage("Lỗi xác thực Face ID: timeout", "en"),
    "Face ID verification error: timeout"
  );
  assert.equal(
    I18n.localizeServerMessage("OTP token expired or invalid", "vi"),
    "Mã OTP đã hết hạn hoặc không hợp lệ."
  );
  assert.equal(I18n.localizeDeliveryTime("Nhanh / Auto", "en"), "Instant / Auto");
  assert.equal(I18n.localizeDeliveryTime("1-5 Phút", "en"), "1-5 min");
});
