(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.IUnlockIdentifier = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const RBI_MAP = {
    "01": "CTIA (North America)",
    "30": "BABT (Global / Europe)",
    "33": "BABT (Global / Europe)",
    "35": "BABT (Global / Apple & Major OEMs)",
    "44": "BABT (UK / Europe)",
    "45": "TTA (South Korea)",
    "49": "CETECOM (Germany / Europe)",
    "50": "BZT / CETECOM",
    "51": "Cetecom / Global",
    "52": "Cetecom / Global",
    "53": "Cetecom / Global",
    "54": "Cetecom / Global",
    "86": "TAF (China / Xiaomi, Huawei, OPPO)",
    "91": "MSAI (India)",
    "98": "BABT / Multi-mode",
    "99": "GHA (Dual-mode / CDMA-LTE)",
  };

  function normalizeId(raw) {
    return String(raw || "").replace(/\s+/g, "").toUpperCase();
  }

  function luhnCheckDigit(first14) {
    if (!/^\d{14}$/.test(first14)) return null;
    let sum = 0;
    for (let i = 0; i < 14; i++) {
      let n = Number(first14[i]);
      if (i % 2 === 1) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
    }
    return (10 - (sum % 10)) % 10;
  }

  function luhnValid(digits15) {
    if (!/^\d{15}$/.test(digits15)) return false;
    const expected = luhnCheckDigit(digits15.slice(0, 14));
    return expected === Number(digits15[14]);
  }

  function maskTail(raw) {
    const v = normalizeId(raw);
    if (v.length < 6) return v;
    return "•••• " + v.slice(-4);
  }

  function maskMiddle(raw) {
    const v = normalizeId(raw);
    if (v.length < 6) return v;
    return v.slice(0, 2) + "•".repeat(Math.max(2, v.length - 6)) + v.slice(-4);
  }

  function analyzeIdentifier(raw) {
    const normalized = normalizeId(raw);
    if (!normalized) {
      return {
        valid: false,
        kind: "empty",
        normalized: "",
        masked: "",
        tail: "",
        luhnOk: false,
        expectedCheckDigit: null,
        tac: "",
        rbi: "",
        rbiLabel: "",
        formatHint: "Enter 15-digit IMEI or 8–20 char Serial",
        error: "Enter a 15-digit IMEI or a serial of at least 8 characters.",
      };
    }

    if (/^\d+$/.test(normalized)) {
      if (normalized.length === 15) {
        const expected = luhnCheckDigit(normalized.slice(0, 14));
        const ok = expected === Number(normalized[14]);
        const tac = normalized.slice(0, 8);
        const rbi = normalized.slice(0, 2);
        return {
          valid: ok,
          kind: "imei",
          normalized,
          masked: maskMiddle(normalized),
          tail: maskTail(normalized),
          luhnOk: ok,
          expectedCheckDigit: expected,
          tac,
          rbi,
          rbiLabel: RBI_MAP[rbi] || "GSM Association TAC",
          formatHint: ok
            ? `15-digit IMEI · Luhn valid · TAC ${tac}`
            : `15 digits · Checksum mismatch (expected ending in ${expected})`,
          error: ok
            ? ""
            : `This 15-digit number fails the IMEI check digit (expected last digit ${expected}), so it is not sent.`,
        };
      }

      return {
        valid: false,
        kind: "partial_imei",
        normalized,
        masked: maskMiddle(normalized),
        tail: maskTail(normalized),
        luhnOk: false,
        expectedCheckDigit: normalized.length === 14 ? luhnCheckDigit(normalized) : null,
        tac: normalized.length >= 8 ? normalized.slice(0, 8) : "",
        rbi: normalized.length >= 2 ? normalized.slice(0, 2) : "",
        rbiLabel: RBI_MAP[normalized.slice(0, 2)] || "",
        formatHint:
          normalized.length < 15
            ? `${normalized.length}/15 digits for IMEI`
            : `${normalized.length} digits (IMEI must be exactly 15 digits)`,
        error: "Enter a 15-digit IMEI or an alphanumeric serial of at least 8 characters.",
      };
    }

    const serialOk = /^[A-Z0-9][A-Z0-9-]{7,19}$/.test(normalized) && /[A-Z]/.test(normalized);
    let formatHint = "Alphanumeric Serial";
    if (serialOk) {
      if (/^[A-Z0-9]{10}$/.test(normalized)) formatHint = "10-char Serial (Apple modern / OEM)";
      else if (/^[A-Z0-9]{12}$/.test(normalized)) formatHint = "12-char Serial (Apple legacy / OEM)";
      else if (/^[A-Z0-9]{11}$/.test(normalized)) formatHint = "11-char Serial";
      else formatHint = `${normalized.length}-char Serial`;
    } else {
      formatHint = "Serial needs 8–20 alphanumeric chars";
    }

    return {
      valid: serialOk,
      kind: serialOk ? "serial" : "invalid",
      normalized,
      masked: maskMiddle(normalized),
      tail: maskTail(normalized),
      luhnOk: false,
      expectedCheckDigit: null,
      tac: "",
      rbi: "",
      rbiLabel: "",
      formatHint,
      error: serialOk ? "" : "Enter a 15-digit IMEI or a serial of at least 8 characters.",
    };
  }

  return {
    RBI_MAP,
    normalizeId,
    luhnCheckDigit,
    luhnValid,
    maskTail,
    maskMiddle,
    analyzeIdentifier,
  };
});
