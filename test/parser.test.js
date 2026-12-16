const test = require("node:test");
const assert = require("node:assert/strict");
const {
  luhnValid,
  luhnCheckDigit,
  analyzeIdentifier,
  maskTail,
  maskMiddle,
} = require("../public/js/identifier");
const { parseReport, SAMPLES } = require("../public/js/report-parser");

test("validates IMEI Luhn checksum and computes expected digit", () => {
  const valid15 = "35355177480034" + luhnCheckDigit("35355177480034");
  assert.equal(luhnValid(valid15), true);
  assert.equal(analyzeIdentifier(valid15).valid, true);
  assert.equal(analyzeIdentifier(valid15).kind, "imei");

  const wrongLastDigit = (Number(valid15[14]) + 1) % 10;
  const bad15 = valid15.slice(0, 14) + wrongLastDigit;
  const badRes = analyzeIdentifier(bad15);
  assert.equal(badRes.valid, false);
  assert.equal(badRes.luhnOk, false);
  assert.equal(badRes.expectedCheckDigit, Number(valid15[14]));
});

test("validates Apple/OEM serial formats and masking", () => {
  const s10 = analyzeIdentifier("k9x4m2p8q1");
  assert.equal(s10.valid, true);
  assert.equal(s10.kind, "serial");
  assert.equal(s10.normalized, "K9X4M2P8Q1");
  assert.equal(maskTail("K9X4M2P8Q1"), "•••• P8Q1");
  assert.equal(maskMiddle("K9X4M2P8Q1"), "K9••••P8Q1");
});

test("parses clean iPhone report without false-positive black color alert", () => {
  const raw = [
    "Model: iPhone 15 Pro 256GB",
    "Color: Space Black",
    "Model Number: A2848",
    "IMEI: 353551774800340",
    "Find My iPhone: OFF",
    "iCloud Status: Clean",
    "SIM-Lock: Unlocked",
    "Warranty Status: Out Of Warranty",
  ].join("\n");
  const parsed = parseReport(raw, { service: "All-in-one" });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.verdict.tone, "clear");
  assert.equal(parsed.verdict.title, "No issues found");
  assert.equal(parsed.deviceTone, "black");

  const colorField = parsed.fields.find((f) => f.key === "Color");
  assert.equal(colorField.tone, "neutral");
  const fmiField = parsed.fields.find((f) => f.key === "Find My iPhone");
  assert.equal(fmiField.tone, "good");
});

test("parses HTML table report and extracts Apple CDS device image", () => {
  const html = `
    <div>
      <img src="https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-15-blue.png">
      <table>
        <tr><th>Model</th><td>iPhone 15 128GB Blue</td></tr>
        <tr><th>Find My iPhone</th><td>ON</td></tr>
        <tr><th>iCloud Status</th><td>Lost</td></tr>
        <tr><th>MDM</th><td>Enrolled</td></tr>
      </table>
    </div>
  `;
  const parsed = parseReport(html);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.imageUrl, "https://cdsassets.apple.com/live/7WUAS350/images/iphone/iphone-15-blue.png");
  assert.equal(parsed.verdict.tone, "alert");
  assert.equal(parsed.deviceTone, "blue");
});

test("parses JSON reports and all built-in sample reports", () => {
  const jsonParsed = parseReport(
    JSON.stringify({
      Model: "Xiaomi 14",
      "Mi Cloud": "OFF",
      "Blacklist Status": "Clean",
    })
  );
  assert.equal(jsonParsed.ok, true);
  assert.equal(jsonParsed.verdict.tone, "clear");

  Object.values(SAMPLES).forEach((sample) => {
    const res = parseReport(sample.raw, { service: sample.service, identifier: sample.identifier });
    assert.equal(res.ok, true);
    assert.ok(res.sections.length > 0);
  });
});

test("Knox report summary omits missing-check filler text", () => {
  const knoxRaw = [
    "IMEI: 351184067185758",
    "Model: SM-S928U",
    "Model Name: Galaxy S24 ULTRA",
    "Knox Registered: OFF",
    "Knox Message: This device is not registered under Samsung Knox Guard, a remote security and device management system and is not subject to any locking or monitoring policies.",
  ].join("\n");
  const parsed = parseReport(knoxRaw, {
    service: "Check Knox Guard On/Off S1",
    identifier: "351184067185758",
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.verdict.tone, "clear");
  assert.doesNotMatch(parsed.summary, /not included/i);
  const msgField = parsed.fields.find((f) => /Knox Message/i.test(f.key));
  assert.ok(msgField);
  assert.match(msgField.value, /Samsung Knox Guard/);
});

test("preserves exact API field order across HTML, plain, and JSON without hardcoded category sorting", () => {
  const knoxHtml =
    "<strong>IMEI:</strong> 355500727417560<br>" +
    "<strong>Brand:</strong> Samsung Korea<br>" +
    "<strong>Model:</strong> Galaxy A17<br>" +
    "<strong>Model Name:</strong> SM-A175F/DS<br>" +
    "<strong>Knox Registered:</strong> OFF<br>" +
    "<strong>Knox Message:</strong> Clean device";
  const parsedHtml = parseReport(knoxHtml, { service: "Check Knox Guard On/Off S1" });
  assert.deepEqual(
    parsedHtml.fields.map((f) => f.key),
    ["IMEI", "Brand", "Model", "Model Name", "Knox Registered", "Knox Message"]
  );
  assert.deepEqual(
    parsedHtml.sections.flatMap((s) => s.items.map((i) => i.key)),
    ["IMEI", "Brand", "Model", "Model Name", "Knox Registered", "Knox Message"]
  );

  const gsmaHtml =
    '<img src="https://km.support.apple.com/kb/image.jsp?productid=301003&size=200x200"><br>' +
    "Download Link: https://example.com/report<br>" +
    "https://example.com/bare-link<br>" +
    "Find My iPhone: OFF";
  const parsedGsma = parseReport(gsmaHtml);
  assert.equal(parsedGsma.imageUrl, "https://km.support.apple.com/kb/image.jsp?productid=301003&size=200x200");
  assert.equal(parsedGsma.fields[0].key, "Download Link");
  assert.equal(parsedGsma.fields[0].value, "https://example.com/report");
  assert.equal(parsedGsma.fields[1].value, "https://example.com/bare-link");
});
