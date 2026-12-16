const test = require("node:test");
const assert = require("node:assert/strict");
const Scanner = require("../public/js/scanner");
const ApiClient = require("../public/js/api-client");

test("Scanner extracts Luhn-valid IMEI, IMEI2, and Serial from *#06# OCR text", () => {
  const ocrSample = `
    SETTINGS
    Device Info
    IMEI 35 432943 557402 0
    IMEI2: 353551774800341
    Serial Number: C02Z91ABCD12
    WARRANTY AVAILABLE
  `;
  const candidates = Scanner.extractCandidatesFromText(ocrSample, { preferKind: "imei", source: "OCR" });
  const values = candidates.map((c) => c.value);

  assert.ok(values.includes("354329435574020"), "Should extract spaced IMEI 1");
  assert.ok(values.includes("353551774800341"), "Should extract IMEI 2");
  assert.ok(values.includes("C02Z91ABCD12"), "Should extract tagged Serial");
  assert.equal(values.includes("SETTINGS"), false, "Should ignore UI words");
  assert.equal(values.includes("WARRANTY"), false, "Should ignore non-serial words");
  assert.equal(candidates[0].kind, "imei");
});

test("Scanner repairs common OCR character confusions strictly when Luhn checksum passes", () => {
  // '354329435574020' with OCR confusions O->0, S->5, I->1, B->8
  const recovered = Scanner.repairOcrImeiToken("3S432943SS74O20");
  assert.equal(recovered, "354329435574020");

  // Wrong Luhn check digit after OCR mapping must be rejected
  assert.equal(Scanner.repairOcrImeiToken("3S432943SS74O29"), "");
});

test("Scanner prioritizes Serial over IMEI when service prefers serial", () => {
  const sample = "IMEI: 354329435574020\nS/N: F2L99123ABCD";
  const cands = Scanner.extractCandidatesFromText(sample, { preferKind: "serial", source: "OCR" });
  assert.equal(cands[0].kind, "serial");
  assert.equal(cands[0].value, "F2L99123ABCD");
});

test("Scanner prioritizes IMEI1 over IMEI2 and SN and excludes EID/ICCID like iunlockteam", () => {
  const samsungPhotoOcr = `
    IMEI(MEID) and S/N
    IMEI1
    350414970516448 / 01
    IMEI2
    350421610516449 / 01
    EID
    89043051202300838925000341814239
    SN
    R5CY42WWCNT
    OK
  `;
  const candidates = Scanner.extractCandidatesFromText(samsungPhotoOcr, { preferKind: "imei", source: "OCR" });
  const values = candidates.map((c) => c.value);

  assert.equal(candidates[0].value, "350414970516448", "Must prioritize Luhn-valid IMEI1 first");
  assert.equal(candidates[0].kind, "imei");
  assert.ok(values.includes("350421610516449"), "Should keep IMEI2 as secondary candidate");
  assert.ok(values.includes("R5CY42WWCNT"), "Should keep Serial as secondary candidate");
  assert.equal(values.some((v) => v.startsWith("89043")), false, "Must never slice EID/ICCID into candidates");
  assert.equal(values.includes("THIENNHANGSM"), false);
});

test("Scanner stitches multi-line split IMEIs and strips glued /01 SVN suffixes", () => {
  const splitOcr = "IMEI\n3543\n2943\n5574\n020\nSerial Number: C02Z91ABCD12";
  const cands = Scanner.extractCandidatesFromText(splitOcr, { preferKind: "imei", source: "OCR" });
  assert.equal(cands[0].value, "354329435574020");

  const gluedSvn = "IMEI: 35432943557402001\nICCID 8984012345678901234";
  const cands2 = Scanner.extractCandidatesFromText(gluedSvn, { preferKind: "imei", source: "OCR" });
  assert.equal(cands2[0].value, "354329435574020");
  assert.equal(cands2.some((c) => c.value.startsWith("8984")), false);
});

test("Scanner extracts IMEI1 first even from noisy *#06# OCR text with suffix artifacts", () => {
  const noisyOcr = [
    "IMEI(MEID) and S/N\nIMEN\n350414970516448 / 01 F\n350421610516449 / 01 B\nEID rr\n89043051202300838925000341814239 ae\nSN a\nRSCY42WWCNT",
  ];
  const cands = Scanner.extractCandidatesFromText(noisyOcr, { preferKind: "imei", source: "OCR" });
  assert.equal(cands[0].value, "350414970516448");
  assert.equal(cands[0].kind, "imei");
  assert.equal(cands.some((c) => c.value.startsWith("8904305")), false);

  const imei2ExplicitOcr = "-\nIMEN(MEID) and S/N\nIMEN\n350414970516448 / 01 »\n\nIMEI2\n350421610516449 / 01 3 |";
  const candsOrdered = Scanner.extractCandidatesFromText(imei2ExplicitOcr, { preferKind: "imei", source: "OCR" });
  assert.equal(candsOrdered[0].value, "350414970516448");
  assert.equal(candsOrdered[1].value, "350421610516449");
  assert.equal(candsOrdered[1].label, "IMEI 2");
});

test("ApiClient.normalizeBase locks strictly to https://www.gsmunlock247.com", () => {
  assert.equal(ApiClient.normalizeBase("http://localhost/mycode-base/iunlockteam"), "https://www.gsmunlock247.com");
  assert.equal(ApiClient.normalizeBase("http://127.0.0.1/mycode-base/iunlockteam"), "https://www.gsmunlock247.com");
  assert.equal(ApiClient.normalizeBase("https://evil.test"), "https://www.gsmunlock247.com");
  assert.equal(ApiClient.normalizeBase("https://www.gsmunlock247.com/api"), "https://www.gsmunlock247.com");
});
