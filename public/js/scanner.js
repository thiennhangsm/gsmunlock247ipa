(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./identifier"));
  } else {
    root.IUnlockScanner = factory(root.IUnlockIdentifier);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (idMod) {
  const NOISE_WORDS = new Set([
    "SETTINGS",
    "KEYBOARD",
    "SAMSUNG",
    "IPHONE",
    "APPLE",
    "ANDROID",
    "BATTERY",
    "NETWORK",
    "CARRIER",
    "WARRANTY",
    "HARDWARE",
    "SOFTWARE",
    "FIRMWARE",
    "BASEBAND",
    "PROTOCOL",
    "BLUETOOTH",
    "WIFIADDR",
    "UNKNOWN",
    "NOTFOUND",
    "AVAILABLE",
    "CHARGING",
    "MODELNAME",
    "SERIALNO",
    "DEVICEID",
    "UNLOCKED",
    "REGISTERED",
    "CHECKING",
    "VERSION",
    "CAPACITY",
    "STORAGE",
    "SECURITY",
  ]);

  const OCR_DIGIT_MAP = {
    O: "0",
    o: "0",
    Q: "0",
    D: "0",
    I: "1",
    i: "1",
    l: "1",
    L: "1",
    "|": "1",
    "!": "1",
    Z: "2",
    z: "2",
    S: "5",
    s: "5",
    b: "6",
    G: "6",
    g: "9",
    T: "7",
    B: "8",
    q: "9",
  };

  function luhnOk(digits15) {
    return Boolean(idMod && typeof idMod.luhnValid === "function" && idMod.luhnValid(digits15));
  }

  function looksLikeIccidOrEid(digits) {
    const d = String(digits || "").replace(/\D+/g, "");
    if (!d) return false;
    return d.length >= 18 || (d.length >= 16 && d.startsWith("89"));
  }

  function repairOcrImeiToken(rawToken) {
    const clean = String(rawToken || "")
      .replace(/[\s\-./_:\u00A0]+/g, "")
      .trim();
    if (!clean || clean.length < 15 || clean.length > 17) return "";
    // Reject obvious SIM ICCID / EID numbers (18+ digits or starting with 89)
    if (/^\d+$/.test(clean)) {
      if (clean.length === 15) return luhnOk(clean) ? clean : "";
      if (clean.length === 17 && /^(\d{15})0[1-9]$/.test(clean)) {
        const base15 = clean.slice(0, 15);
        return luhnOk(base15) ? base15 : "";
      }
      return "";
    }
    const mapWithG = (gDigit) =>
      clean
        .split("")
        .map((ch) => (ch === "G" ? gDigit : /\d/.test(ch) ? ch : OCR_DIGIT_MAP[ch] || ""))
        .join("");

    for (const gChoice of ["9", "6"]) {
      const mapped = mapWithG(gChoice);
      if (mapped.length === 15 && luhnOk(mapped)) {
        return mapped;
      }
      if (mapped.length === 17 && /^(\d{15})0[1-9]$/.test(mapped)) {
        const base15 = mapped.slice(0, 15);
        if (luhnOk(base15)) return base15;
      }
    }
    return "";
  }

  // Ported from iunlockteam TelegramPhotoImeiExtractor::stitchSplitImeiLines
  function stitchSplitImeiLines(text) {
    const lines = String(text || "").split(/\r?\n/);
    const out = [];
    let buf = "";
    const flush = () => {
      if (buf) {
        out.push(buf);
        buf = "";
      }
    };
    for (const rawLine of lines) {
      const line = String(rawLine || "").trim();
      if (!line) {
        flush();
        continue;
      }
      const digits = line.replace(/\D+/g, "");
      const isDigitChunk =
        digits.length >= 2 &&
        digits.length <= 13 &&
        /^[\d\s\-.:]+$/.test(line);
      if (isDigitChunk) {
        if (buf && buf.length >= 14) {
          flush();
        }
        buf += digits;
        if (buf.length >= 15) {
          flush();
        }
        continue;
      }
      flush();
      out.push(line);
    }
    flush();
    return out.join("\n");
  }

  // Ported from iunlockteam TelegramPhotoImeiExtractor::parseOcrText + imei-scan-tools.js
  function preprocessOcrText(rawText) {
    let text = String(rawText || "").trim();
    if (!text) return "";

    text = stitchSplitImeiLines(text);

    // Strip Samsung/Android "/ 01" SVN suffix before merging digit runs across spaces
    text = text.replace(/(\d{14,15})\s*[\/\-]\s*\d{1,2}(?![0-9])/g, "$1");

    // Multi-pass merge of separated digit chunks ("35 432943 557402 0" -> "354329435574020")
    let prev = "";
    let guard = 0;
    while (text !== prev && guard < 8) {
      prev = text;
      text = text.replace(/(\d)[ \t\-.:]+(\d)/g, "$1$2");
      guard += 1;
    }

    // Strip any trailing /01 or glued 01 SVN suffix after digit merge
    text = text.replace(/(\d{15})[\/\-]\d{1,2}(?![0-9])/g, "$1");

    // Repair inline lookalike digit tokens of 15-17 chars if Luhn passes
    text = text.replace(/\b[0-9OoIl|SsBZGg]{15,17}\b/g, (token) => {
      if (/^\d+$/.test(token)) return token;
      const repaired = repairOcrImeiToken(token);
      return repaired || token;
    });

    return text;
  }

  function normalizeImeiDigits(raw) {
    let digits = String(raw || "").replace(/\D+/g, "");
    if (!digits || looksLikeIccidOrEid(digits)) return "";
    if (digits.length === 17 && /^(\d{15})0[1-9]$/.test(digits)) {
      digits = digits.slice(0, 15);
    }
    if (digits.length < 14 || digits.length > 17) return "";
    if (digits.length > 15) {
      digits = digits.slice(0, 15);
    }
    return digits;
  }

  function isLikelySerial(rawToken) {
    const clean = String(rawToken || "")
      .replace(/[^A-Z0-9]/gi, "")
      .toUpperCase();
    if (clean.length < 8 || clean.length > 14) return false;
    if (/^\d+$/.test(clean)) return false;
    if (NOISE_WORDS.has(clean)) return false;
    // Device serials mix letters and digits (rejects pure words like THIENNHANGSM, SAMSUNG, IPHONE)
    if (!/[A-Z]/.test(clean) || !/\d/.test(clean)) return false;
    if (/^(?:IMEI|MEID|ICCID|EID|SERIAL)[0-9]?$/i.test(clean)) return false;
    return true;
  }

  function normalizeLockCodeCandidate(raw) {
    let token = String(raw || "").toUpperCase().trim();
    if (!token) return "";
    if (/\s/.test(token)) {
      const parts = token
        .split(/\s+/)
        .map((p) => p.replace(/[^A-Z0-9]/g, ""))
        .filter(Boolean);
      token = parts.length >= 3 && parts.length <= 5 ? parts.join("-") : token.replace(/\s+/g, "");
    }
    token = token.replace(/[^A-Z0-9\-]/g, "");
    if (!token) return "";
    const alnum = token.replace(/[^A-Z0-9]/g, "");
    const digitsOnly = alnum.replace(/\D/g, "");
    if (alnum && digitsOnly === alnum && digitsOnly.length >= 14 && digitsOnly.length <= 17) {
      return "";
    }
    if (!token.includes("-") && (token.length === 15 || token.length === 16)) {
      token = `${token.slice(0, 4)}-${token.slice(4, 8)}-${token.slice(8, 12)}-${token.slice(12)}`;
    }
    return /^[A-Z0-9]{3,6}(?:-[A-Z0-9]{3,6}){2,4}$/.test(token) ? token : "";
  }

  function extractLockCodes(text) {
    const plain = String(text || "");
    if (!plain) return [];
    const out = [];
    const seen = new Set();
    const push = (raw) => {
      const code = normalizeLockCodeCandidate(raw);
      if (code && !seen.has(code)) {
        seen.add(code);
        out.push(code);
      }
    };
    let m;
    const hyphenRe = /\b([A-Z0-9]{3,6}(?:-[A-Z0-9]{3,6}){2,4})\b/gi;
    while ((m = hyphenRe.exec(plain)) !== null) push(m[1]);
    return out;
  }

  function addCandidate(map, { value, kind, label, source, score, untagged }) {
    const clean = String(value || "")
      .replace(/\s+/g, "")
      .toUpperCase();
    if (!clean) return;
    const prev = map.get(clean);
    if (prev && prev.label === "IMEI 2" && (untagged || (label === "IMEI" && source === "Barcode"))) {
      return;
    }
    if (!prev || score > prev.score) {
      map.set(clean, {
        value: clean,
        kind,
        label: label || (kind === "imei" ? "IMEI" : kind === "lock_code" ? "Lock Code" : "Serial"),
        source: source || "scan",
        score,
      });
    }
  }

  function cleanBarcodePayload(raw) {
    let val = String(raw || "").trim();
    if (!val) return [];
    const results = [];
    // GS1 / Apple box barcodes occasionally prefix S or 1P before serial
    if (/^[Ss][A-Z0-9]{8,14}$/.test(val)) {
      results.push(val.slice(1));
    }
    // Samsung / carrier barcodes may append "/01" SVN after IMEI
    const svnMatch = val.match(/^(\d{15})\s*[\/\-]\s*\d{1,2}$/);
    if (svnMatch) {
      results.push(svnMatch[1]);
    }
    if (/^https?:\/\//i.test(val)) {
      try {
        const u = new URL(val);
        for (const key of ["imei", "imei1", "imei2", "sn", "serial", "s"]) {
          const p = u.searchParams.get(key);
          if (p) results.push(p);
        }
      } catch (e) {}
    }
    results.push(val);
    return results;
  }

  function extractBoundedDigitRuns(text) {
    // Finds contiguous digit sequences along with exact length so 32-digit EID / 19-digit ICCID are never sliced into fake 15-digit IMEIs
    return String(text || "").match(/\d{14,34}/g) || [];
  }

  function extractCandidatesFromText(textInputs, options = {}) {
    const inputs = Array.isArray(textInputs) ? textInputs : [textInputs];
    const preferKind = options.preferKind === "serial" ? "serial" : "imei";
    const sourceLabel = options.source || "OCR";
    const map = new Map();

    for (const rawItem of inputs) {
      const rawText = String(rawItem || "");
      if (!rawText.trim()) continue;

      const text = preprocessOcrText(rawText);
      const variants = text && text !== rawText ? [text, rawText] : [rawText];

      // 1. Direct barcode token handling (filter EID/ICCID explicitly)
      for (const variant of cleanBarcodePayload(rawText)) {
        const compact = variant.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
        if (/^\d+$/.test(compact)) {
          if (looksLikeIccidOrEid(compact)) continue;
          const norm = normalizeImeiDigits(compact);
          if (norm.length === 15) {
            addCandidate(map, {
              value: norm,
              kind: "imei",
              label: "IMEI",
              source: sourceLabel,
              score: luhnOk(norm) ? 132 : 80,
            });
          } else if (norm.length === 14) {
            addCandidate(map, {
              value: norm,
              kind: "imei",
              label: "MEID",
              source: sourceLabel,
              score: 86,
            });
          }
        } else if (isLikelySerial(compact)) {
          addCandidate(map, {
            value: compact,
            kind: "serial",
            label: "Serial",
            source: sourceLabel,
            score: sourceLabel === "Barcode" ? 78 : 60,
          });
        }
      }

      for (const itemText of variants) {
        let m;

        // 2. Tagged Primary IMEI / IMEI1 (excludes IMEI2 & eSIM, allows multiline like "IMEI1\n3504...")
        const taggedPrimaryRe = /(?:^|[\r\n\s])IMEI\s*(?:\(\s*MEID\s*\)\s*and\s*S\/N)?\s*(?!2\b)(?:1|PRIMARY|SLOT\s*1)?\s*[:#/\-\s]+([0-9OIl|LSBGZTq\s\-.]{14,26})/gi;
        while ((m = taggedPrimaryRe.exec(itemText)) !== null) {
          const slice = m[1].replace(/\s*[\/\-]\s*\d{1,2}\b.*$/, "");
          const repaired = repairOcrImeiToken(slice) || normalizeImeiDigits(slice);
          if (repaired && !looksLikeIccidOrEid(repaired)) {
            addCandidate(map, {
              value: repaired,
              kind: "imei",
              label: "IMEI",
              source: sourceLabel,
              score: repaired.length === 15 && luhnOk(repaired) ? 136 : 96,
            });
          }
        }

        // 3. Tagged Secondary IMEI 2 / eSIM
        const taggedImei2Re = /(?:IMEI\s*(?:2|\(\s*eSIM\s*\)|SECONDARY|SLOT\s*2))\s*[:#/\-\s]+([0-9OIl|LSBGZTq\s\-.]{14,26})/gi;
        while ((m = taggedImei2Re.exec(itemText)) !== null) {
          const slice = m[1].replace(/\s*[\/\-]\s*\d{1,2}\b.*$/, "");
          const repaired = repairOcrImeiToken(slice) || normalizeImeiDigits(slice);
          if (repaired && !looksLikeIccidOrEid(repaired)) {
            addCandidate(map, {
              value: repaired,
              kind: "imei",
              label: "IMEI 2",
              source: sourceLabel,
              score: repaired.length === 15 && luhnOk(repaired) ? 116 : 90,
            });
          }
        }

        // 4. Line-by-line inspection matching TelegramPhotoImeiExtractor (skips EID/ICCID lines)
        const lines = itemText.split(/\r?\n/);
        for (let idx = 0; idx < lines.length; idx++) {
          const line = lines[idx].trim();
          if (!line) continue;
          if (/^(?:EID|ICCID)\b/i.test(line)) continue;

          const nextLine = idx + 1 < lines.length ? lines[idx + 1].trim() : "";
          const imei2Line = line.match(/^IMEI\s*2\s*[:#-]?\s*(.*)$/i);
          if (imei2Line) {
            const candidateRaw = imei2Line[1].trim() || nextLine;
            const norm = repairOcrImeiToken(candidateRaw) || normalizeImeiDigits(candidateRaw);
            if (norm) {
              addCandidate(map, {
                value: norm,
                kind: "imei",
                label: "IMEI 2",
                source: sourceLabel,
                score: norm.length === 15 && luhnOk(norm) ? 118 : 92,
              });
            }
            continue;
          }

          const imei1Line = line.match(/^IMEI\s*1?\s*[:#-]?\s*(.*)$/i);
          if (imei1Line) {
            const candidateRaw = imei1Line[1].trim() || nextLine;
            const norm = repairOcrImeiToken(candidateRaw) || normalizeImeiDigits(candidateRaw);
            if (norm) {
              addCandidate(map, {
                value: norm,
                kind: "imei",
                label: "IMEI",
                source: sourceLabel,
                score: norm.length === 15 && luhnOk(norm) ? 138 : 98,
              });
            }
            continue;
          }

          const snLine = line.match(/^(?:SERIAL\s*(?:NUMBER|NO\.?|#)?|S\/N|SN)\s*[:#-]?\s*(.*)$/i);
          if (snLine) {
            const rawSn = (snLine[1].trim() || nextLine).replace(/[^A-Z0-9]/gi, "").toUpperCase();
            if (isLikelySerial(rawSn)) {
              addCandidate(map, {
                value: rawSn,
                kind: "serial",
                label: "Serial",
                source: sourceLabel,
                score: 76,
              });
            }
          }
        }

        // 5. Boundary-safe untagged 15-digit IMEIs and 14-digit MEIDs (never carves EID/ICCID)
        for (const run of extractBoundedDigitRuns(itemText)) {
          if (looksLikeIccidOrEid(run)) continue;
          if (run.length === 15) {
            if (luhnOk(run)) {
              addCandidate(map, {
                value: run,
                kind: "imei",
                label: "IMEI",
                source: sourceLabel,
                score: 126,
                untagged: true,
              });
            }
          } else if (run.length === 17 && /^(\d{15})0[1-9]$/.test(run)) {
            const base15 = run.slice(0, 15);
            if (luhnOk(base15)) {
              addCandidate(map, {
                value: base15,
                kind: "imei",
                label: "IMEI",
                source: sourceLabel,
                score: 124,
                untagged: true,
              });
            }
          } else if (run.length === 14) {
            addCandidate(map, {
              value: run,
              kind: "imei",
              label: "MEID",
              source: sourceLabel,
              score: 84,
              untagged: true,
            });
          }
        }

        // 6. OCR lookalike digit tokens of 15-17 chars verified strictly via Luhn
        const mixedHits = itemText.match(/\b[0-9OIl|LSBGZ]{15,17}\b/g) || [];
        for (const tok of mixedHits) {
          const repaired = repairOcrImeiToken(tok);
          if (repaired) {
            addCandidate(map, {
              value: repaired,
              kind: "imei",
              label: "IMEI",
              source: sourceLabel,
              score: 120,
              untagged: true,
            });
          }
        }

        // 7. Tagged Serial / S/N / SN inline
        const taggedSerialRe = /(?:SERIAL\s*(?:NO\.?|NUMBER)?|S\/N|SN)\s*[:#/\-\s]+([A-Z0-9\-]{8,16})/gi;
        while ((m = taggedSerialRe.exec(itemText)) !== null) {
          const sn = String(m[1] || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
          if (isLikelySerial(sn)) {
            addCandidate(map, {
              value: sn,
              kind: "serial",
              label: "Serial",
              source: sourceLabel,
              score: 75,
            });
          }
        }

        // 8. Untagged Serial tokens (Apple / Samsung 9-13 alphanumeric)
        const serialTokens = itemText.match(/\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{9,13}\b/g) || [];
        for (const tok of serialTokens) {
          if (isLikelySerial(tok)) {
            addCandidate(map, {
              value: tok,
              kind: "serial",
              label: "Serial",
              source: sourceLabel,
              score: 56,
            });
          }
        }

        // 9. Lock Code fallback (XXXX-XXXX-XXXX-XXX(X))
        for (const lc of extractLockCodes(itemText)) {
          addCandidate(map, {
            value: lc,
            kind: "lock_code",
            label: "Lock Code",
            source: sourceLabel,
            score: 36,
          });
        }
      }
    }

    const list = Array.from(map.values()).map((c) => {
      let rank = c.score;
      if (preferKind === "serial") {
        if (c.kind === "serial") rank += 80;
      } else {
        // Default: prioritize IMEI strictly ("ưu tiên imei") over Serial / Lock Code
        if (c.kind === "imei") rank += 30;
      }
      return Object.assign({}, c, { rank });
    });

    list.sort((a, b) => {
      if (b.rank !== a.rank) return b.rank - a.rank;
      const aLuhn = a.kind === "imei" && a.value.length === 15 && luhnOk(a.value) ? 1 : 0;
      const bLuhn = b.kind === "imei" && b.value.length === 15 && luhnOk(b.value) ? 1 : 0;
      if (bLuhn !== aLuhn) return bLuhn - aLuhn;
      return (b.kind === "imei" ? 1 : 0) - (a.kind === "imei" ? 1 : 0);
    });
    return list;
  }

  function mergeCandidateLists(lists, preferKind) {
    const map = new Map();
    for (const c of lists) {
      if (c && c.value) addCandidate(map, c);
    }
    const merged = Array.from(map.values()).map((c) => {
      let rank = c.score;
      if (preferKind === "serial") {
        if (c.kind === "serial") rank += 80;
      } else if (c.kind === "imei") {
        rank += 30;
      }
      return Object.assign({}, c, { rank });
    });
    merged.sort((a, b) => {
      if (b.rank !== a.rank) return b.rank - a.rank;
      const aLuhn = a.kind === "imei" && a.value.length === 15 && luhnOk(a.value) ? 1 : 0;
      const bLuhn = b.kind === "imei" && b.value.length === 15 && luhnOk(b.value) ? 1 : 0;
      if (bLuhn !== aLuhn) return bLuhn - aLuhn;
      return (b.kind === "imei" ? 1 : 0) - (a.kind === "imei" ? 1 : 0);
    });
    return merged;
  }

  function hasPrimarySatisfied(candidates, preferKind) {
    if (!candidates || !candidates.length) return false;
    if (preferKind === "serial") {
      return candidates.some((c) => c.kind === "serial");
    }
    return candidates.some((c) => c.kind === "imei" && c.value.length === 15 && luhnOk(c.value));
  }

  function resolveVendorUrl(relPath) {
    const clean = String(relPath || "").replace(/^\/+/, "");
    if (typeof window !== "undefined" && window.location && window.location.href) {
      try {
        const baseHref = window.location.href.split("#")[0].split("?")[0];
        const dirHref = baseHref.endsWith("/") ? baseHref : baseHref.replace(/[^/]*$/, "");
        return new URL(clean, dirHref).href;
      } catch (e) {
        try {
          return new URL(clean, window.location.href).href;
        } catch (err) {}
      }
    }
    return "/" + clean;
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      if (typeof FileReader === "undefined") {
        reject(new Error("FileReader unavailable"));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read file bytes"));
      reader.readAsDataURL(blob);
    });
  }

  function getNativeOcrPlugin() {
    if (typeof window === "undefined") return null;
    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.IUnlockImeiOcr;
    return plugin && typeof plugin.scanImage === "function" ? plugin : null;
  }

  async function tryNativeIosOcr(source, preferKind) {
    const plugin = getNativeOcrPlugin();
    if (!plugin) return null;

    let imageBase64 = "";
    try {
      if (typeof Blob !== "undefined" && source instanceof Blob) {
        imageBase64 = await blobToDataUrl(source);
      } else if (typeof HTMLVideoElement !== "undefined" && source instanceof HTMLVideoElement) {
        const vw = source.videoWidth || source.clientWidth || 0;
        const vh = source.videoHeight || source.clientHeight || 0;
        if (!vw || !vh) return null;
        const canvas = document.createElement("canvas");
        canvas.width = vw;
        canvas.height = vh;
        canvas.getContext("2d").drawImage(source, 0, 0, vw, vh);
        imageBase64 = canvas.toDataURL("image/jpeg", 0.9);
      } else if (typeof HTMLCanvasElement !== "undefined" && source instanceof HTMLCanvasElement) {
        imageBase64 = source.toDataURL("image/jpeg", 0.9);
      } else if (typeof HTMLImageElement !== "undefined" && source instanceof HTMLImageElement) {
        const w = source.naturalWidth || source.width;
        const h = source.naturalHeight || source.height;
        if (!w || !h) return null;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(source, 0, 0, w, h);
        imageBase64 = canvas.toDataURL("image/jpeg", 0.9);
      }
    } catch (e) {
      return null;
    }

    if (!imageBase64) return null;

    const nativeRes = await plugin.scanImage({ imageBase64 });
    const barcodes = Array.isArray(nativeRes && nativeRes.barcodes) ? nativeRes.barcodes : [];
    const lines = Array.isArray(nativeRes && nativeRes.lines) ? nativeRes.lines : [];
    const text = String((nativeRes && nativeRes.text) || lines.join("\n"));

    const barcodeCands = extractCandidatesFromText(barcodes, { preferKind, source: "Barcode" });
    const ocrCands = extractCandidatesFromText([text, ...lines], { preferKind, source: "OCR" });
    const merged = mergeCandidateLists([...ocrCands, ...barcodeCands], preferKind);

    return {
      primary: merged.length ? merged[0].value : "",
      candidates: merged,
      method: ocrCands.length ? "ocr" : barcodeCands.length ? "barcode" : "none",
      rawTexts: [...barcodes, text].filter(Boolean),
    };
  }

  let zxingReader = null;
  function getZxingReader() {
    if (zxingReader) return zxingReader;
    const ZX = typeof window !== "undefined" ? window.ZXing : null;
    if (!ZX || !ZX.MultiFormatReader) return null;
    const reader = new ZX.MultiFormatReader();
    const hints = new Map();
    if (ZX.DecodeHintType && ZX.BarcodeFormat) {
      hints.set(ZX.DecodeHintType.TRY_HARDER, true);
      hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS, [
        ZX.BarcodeFormat.CODE_128,
        ZX.BarcodeFormat.CODE_39,
        ZX.BarcodeFormat.ITF,
        ZX.BarcodeFormat.EAN_13,
        ZX.BarcodeFormat.QR_CODE,
        ZX.BarcodeFormat.DATA_MATRIX,
        ZX.BarcodeFormat.PDF_417,
      ]);
    }
    reader.setHints(hints);
    zxingReader = reader;
    return zxingReader;
  }

  function tryZxingDecodeCanvas(canvas, inverted) {
    const ZX = typeof window !== "undefined" ? window.ZXing : null;
    const reader = getZxingReader();
    if (!ZX || !reader) return [];
    const results = [];
    try {
      const source = new ZX.HTMLCanvasElementLuminanceSource(canvas, Boolean(inverted));
      const binarizers = [new ZX.HybridBinarizer(source)];
      if (ZX.GlobalHistogramBinarizer) {
        binarizers.push(new ZX.GlobalHistogramBinarizer(source));
      }
      for (const bin of binarizers) {
        try {
          const bitmap = new ZX.BinaryBitmap(bin);
          const decoded = reader.decode(bitmap);
          const txt = decoded && (decoded.text || (typeof decoded.getText === "function" ? decoded.getText() : ""));
          if (txt && !results.includes(txt)) results.push(String(txt));
        } catch (err) {
          // Normal when probing partial regions
        } finally {
          try {
            reader.reset();
          } catch (e) {}
        }
      }
    } catch (e) {}
    return results;
  }

  function rotateCanvas(srcCanvas, degrees) {
    const rad = (degrees * Math.PI) / 180;
    const swap = degrees === 90 || degrees === 270;
    const w = swap ? srcCanvas.height : srcCanvas.width;
    const h = swap ? srcCanvas.width : srcCanvas.height;
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d");
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    ctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    return out;
  }

  function cropHorizontalStrip(srcCanvas, yRatioStart, yRatioEnd) {
    const y0 = Math.max(0, Math.floor(srcCanvas.height * yRatioStart));
    const y1 = Math.min(srcCanvas.height, Math.ceil(srcCanvas.height * yRatioEnd));
    const h = Math.max(1, y1 - y0);
    const out = document.createElement("canvas");
    out.width = srcCanvas.width;
    out.height = h;
    out.getContext("2d").drawImage(srcCanvas, 0, y0, srcCanvas.width, h, 0, 0, srcCanvas.width, h);
    return out;
  }

  async function detectBarcodesOnCanvas(canvas, options = {}) {
    const rawTexts = [];
    const fastOnly = Boolean(options.fastOnly);
    const preferKind = options.preferKind === "serial" ? "serial" : "imei";
    const pushUnique = (val) => {
      if (val && !rawTexts.includes(val)) rawTexts.push(val);
    };

    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      try {
        const detector = new window.BarcodeDetector({
          formats: ["code_128", "code_39", "ean_13", "qr_code", "itf", "data_matrix"],
        });
        const codes = await detector.detect(canvas);
        for (const c of codes || []) {
          if (c && c.rawValue) pushUnique(c.rawValue);
        }
      } catch (e) {}
    }

    if (rawTexts.length && hasPrimarySatisfied(extractCandidatesFromText(rawTexts, { preferKind, source: "Barcode" }), preferKind)) {
      return rawTexts;
    }

    // Full canvas ZXing scan
    for (const val of tryZxingDecodeCanvas(canvas, false)) pushUnique(val);
    if (!hasPrimarySatisfied(extractCandidatesFromText(rawTexts, { preferKind, source: "Barcode" }), preferKind)) {
      for (const val of tryZxingDecodeCanvas(canvas, true)) pushUnique(val);
    }

    // For photo uploads (fastOnly === false), sweep stacked horizontal & center-column bands so multi-barcode screenshots (*#06# IMEI1/IMEI2/EID/SN) don't stop on SN/EID
    if (!fastOnly && !hasPrimarySatisfied(extractCandidatesFromText(rawTexts, { preferKind, source: "Barcode" }), preferKind)) {
      const box = findBarcodeRegionBox(canvas);
      const colX0 = box.found ? box.x0 : 0.14;
      const colX1 = box.found ? box.x1 : 0.86;
      const centerCol = cropBox(canvas, colX0, 0.08, colX1, 0.94);
      for (const val of tryZxingDecodeCanvas(centerCol, false)) pushUnique(val);

      const bands = [
        [0.0, 0.42],
        [0.24, 0.62],
        [0.48, 0.85],
        [0.65, 1.0],
      ];
      for (const [startR, endR] of bands) {
        if (hasPrimarySatisfied(extractCandidatesFromText(rawTexts, { preferKind, source: "Barcode" }), preferKind)) {
          return rawTexts;
        }
        const strip = cropHorizontalStrip(centerCol.width >= 160 ? centerCol : canvas, startR, endR);
        for (const val of tryZxingDecodeCanvas(strip, false)) pushUnique(val);
      }

      if (!rawTexts.length) {
        for (const deg of [90, 270]) {
          const rotated = rotateCanvas(canvas, deg);
          for (const val of tryZxingDecodeCanvas(rotated, false)) pushUnique(val);
          if (hasPrimarySatisfied(extractCandidatesFromText(rawTexts, { preferKind, source: "Barcode" }), preferKind)) {
            break;
          }
        }
      }
    }

    return rawTexts;
  }

  function cropBox(srcCanvas, x0, y0, x1, y1) {
    const sx = Math.max(0, Math.floor(srcCanvas.width * x0));
    const sy = Math.max(0, Math.floor(srcCanvas.height * y0));
    const sw = Math.max(1, Math.min(srcCanvas.width - sx, Math.ceil(srcCanvas.width * (x1 - x0))));
    const sh = Math.max(1, Math.min(srcCanvas.height - sy, Math.ceil(srcCanvas.height * (y1 - y0))));
    const out = document.createElement("canvas");
    out.width = sw;
    out.height = sh;
    out.getContext("2d", { willReadFrequently: true }).drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return out;
  }

  // Identify horizontal 1D barcode bands using dark+bright stripe balance and
  // vertical column persistence so high-contrast text lines on white backgrounds
  // are never mistaken for barcodes.
  function detectBarcodeRowMask(gray, w, h) {
    const rawCandidate = new Uint8Array(h);
    const spanMinXs = new Int32Array(h);
    const spanMaxXs = new Int32Array(h);
    const rowMids = new Float32Array(h);

    for (let y = 0; y < h; y++) {
      let rowMinX = w;
      let rowMaxX = 0;
      let transitions = 0;
      let prevG = 0;
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const g = gray[rowOff + x];
        if (x > 0 && Math.abs(g - prevG) > 48) {
          transitions++;
          if (x < rowMinX) rowMinX = x;
          if (x > rowMaxX) rowMaxX = x;
        }
        prevG = g;
      }
      const span = rowMaxX - rowMinX + 1;
      if (transitions < 20 || span < w * 0.15) continue;

      let spanLo = 255;
      let spanHi = 0;
      for (let x = rowMinX; x <= rowMaxX; x++) {
        const g = gray[rowOff + x];
        if (g < spanLo) spanLo = g;
        if (g > spanHi) spanHi = g;
      }
      if (spanHi - spanLo < 65) continue;

      const mid = (spanLo + spanHi) * 0.5;
      let darkCount = 0;
      let brightCount = 0;
      for (let x = rowMinX; x <= rowMaxX; x++) {
        const g = gray[rowOff + x];
        if (g < mid - 12) darkCount++;
        else if (g > mid + 12) brightCount++;
      }
      if (darkCount >= span * 0.22 && brightCount >= span * 0.25) {
        rawCandidate[y] = 1;
        spanMinXs[y] = rowMinX;
        spanMaxXs[y] = rowMaxX;
        rowMids[y] = mid;
      }
    }

    const persistsVertically = (y, dy) => {
      const y2 = y + dy;
      if (y2 < 0 || y2 >= h) return false;
      const mid = rowMids[y];
      const off1 = y * w;
      const off2 = y2 * w;
      const x0 = spanMinXs[y];
      const x1 = spanMaxXs[y];
      let darkTotal = 0;
      let darkKept = 0;
      for (let x = x0; x <= x1; x++) {
        if (gray[off1 + x] < mid - 10) {
          darkTotal++;
          const gNear =
            gray[off2 + x] < mid ||
            (x > 0 && gray[off2 + x - 1] < mid) ||
            (x + 1 < w && gray[off2 + x + 1] < mid);
          if (gNear) darkKept++;
        }
      }
      return darkTotal >= 12 && darkKept / darkTotal >= 0.78;
    };

    const candidate = new Uint8Array(h);
    for (let y = 0; y < h; y++) {
      if (!rawCandidate[y]) continue;
      if (persistsVertically(y, 5) || persistsVertically(y, -5)) {
        candidate[y] = 1;
      }
    }

    const maskRow = new Uint8Array(h);
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    let barRows = 0;
    let runStart = -1;

    for (let y = 0; y <= h; y++) {
      if (y < h && candidate[y]) {
        if (runStart < 0) runStart = y;
      } else if (runStart >= 0) {
        if (y - runStart >= 10) {
          for (let yy = runStart; yy < y; yy++) {
            maskRow[yy] = 1;
            barRows++;
            if (spanMinXs[yy] < minX) minX = spanMinXs[yy];
            if (spanMaxXs[yy] > maxX) maxX = spanMaxXs[yy];
            if (yy < minY) minY = yy;
            if (yy > maxY) maxY = yy;
          }
        }
        runStart = -1;
      }
    }

    return { maskRow, barRows, minX, maxX, minY, maxY };
  }

  // Locate stacked barcode clusters (common in Samsung/Android *#06# and box stickers)
  // so phone-on-desk photos automatically crop tightly onto the screen column.
  function findBarcodeRegionBox(srcCanvas) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const fallback = { found: false, x0: 0.16, x1: 0.84, y0: 0.14, y1: 0.88 };
    if (w < 80 || h < 80) return fallback;

    const ctx = srcCanvas.getContext("2d", { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, w, h).data;
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      gray[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    }

    const { barRows, minX, maxX, minY, maxY } = detectBarcodeRowMask(gray, w, h);
    if (barRows >= 12 && maxX - minX > w * 0.15) {
      return {
        found: true,
        x0: Math.max(0, minX / w - 0.1),
        x1: Math.min(1, maxX / w + 0.1),
        y0: Math.max(0, minY / h - 0.18),
        y1: Math.min(1, maxY / h + 0.1),
      };
    }
    return fallback;
  }

  function buildOcrPreprocessedCanvas(srcCanvas, regionBox = null, opts = {}) {
    const cropped = regionBox
      ? cropBox(srcCanvas, regionBox.x0, regionBox.y0, regionBox.x1, regionBox.y1)
      : srcCanvas;
    const sw = cropped.width;
    const sh = cropped.height;

    const work = document.createElement("canvas");
    work.width = sw;
    work.height = sh;
    const wctx = work.getContext("2d", { willReadFrequently: true });
    wctx.drawImage(cropped, 0, 0, sw, sh);

    const imgData = wctx.getImageData(0, 0, sw, sh);
    const d = imgData.data;
    const gray = new Float32Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      const p = i * 4;
      gray[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    }

    const detected = detectBarcodeRowMask(gray, sw, sh);
    const maskRow = new Uint8Array(sh);
    for (let y = 0; y < sh; y++) {
      if (!detected.maskRow[y]) continue;
      const padTop = Math.max(0, y - 3);
      const padBot = Math.min(sh - 1, y + 3);
      for (let yy = padTop; yy <= padBot; yy++) maskRow[yy] = 1;
    }

    let nonBarLum = 0;
    let nonBarCount = 0;
    for (let y = 0; y < sh; y += 2) {
      if (maskRow[y]) continue;
      for (let x = 0; x < sw; x += 2) {
        nonBarLum += gray[y * sw + x];
        nonBarCount++;
      }
    }
    const bgLum = nonBarCount ? nonBarLum / nonBarCount : 128;
    const invert = bgLum < 126;
    const contrast = typeof opts.contrast === "number" ? opts.contrast : invert ? 1.8 : 1.48;
    const mid = invert ? 135 : 128;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = y * sw + x;
        const p = idx * 4;
        if (maskRow[y]) {
          d[p] = 255;
          d[p + 1] = 255;
          d[p + 2] = 255;
          d[p + 3] = 255;
          continue;
        }
        let g = gray[idx];
        if (invert) g = 255 - g;
        g = (g - mid) * contrast + mid;
        g = g < 0 ? 0 : g > 255 ? 255 : g;
        d[p] = g;
        d[p + 1] = g;
        d[p + 2] = g;
        d[p + 3] = 255;
      }
    }
    wctx.putImageData(imgData, 0, 0);

    const targetWidth = Number(opts.targetWidth) || 1250;
    const scale = Math.min(3.0, Math.max(1.0, targetWidth / Math.max(sw, 1)));
    const scaledW = Math.min(2200, Math.max(1, Math.round(sw * scale)));
    const effScale = scaledW / Math.max(sw, 1);
    const scaledH = Math.min(2400, Math.max(1, Math.round(sh * effScale)));
    const pad = 20;

    const out = document.createElement("canvas");
    out.width = scaledW + pad * 2;
    out.height = scaledH + pad * 2;
    const ctx = out.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(work, pad, pad, scaledW, scaledH);
    return out;
  }

  let tessWorkerPromise = null;
  function withTimeout(promise, ms, label) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(label || "Timeout")), ms);
      promise.then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          clearTimeout(timer);
          reject(e);
        }
      );
    });
  }

  async function initTesseractWithFallback(T) {
    const baseOpts = {
      workerPath: resolveVendorUrl("/vendor/worker.min.js"),
      corePath: resolveVendorUrl("/vendor/tesseract-core-lstm.wasm.js"),
      langPath: resolveVendorUrl("/vendor").replace(/\/+$/, ""),
      gzip: true,
    };
    const attempts = [
      { ...baseOpts, workerBlobURL: false, cacheMethod: "write", timeout: 7500 },
      { ...baseOpts, workerBlobURL: true, cacheMethod: "none", timeout: 9500 },
    ];
    let lastErr = null;
    for (const cfg of attempts) {
      try {
        const opts = {
          workerPath: cfg.workerPath,
          corePath: cfg.corePath,
          langPath: cfg.langPath,
          gzip: cfg.gzip,
          workerBlobURL: cfg.workerBlobURL,
          cacheMethod: cfg.cacheMethod,
        };
        return await withTimeout(T.createWorker("eng", 1, opts), cfg.timeout, "Tesseract init timeout");
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("Tesseract init failed");
  }

  async function getTesseractWorker() {
    const T = typeof window !== "undefined" ? window.Tesseract : null;
    if (!T || typeof T.createWorker !== "function") return null;
    if (!tessWorkerPromise) {
      tessWorkerPromise = initTesseractWithFallback(T).catch((err) => {
        tessWorkerPromise = null;
        throw err;
      });
    }
    return tessWorkerPromise;
  }

  async function runOcrOnCanvas(canvas, options = {}) {
    let worker;
    try {
      worker = await getTesseractWorker();
    } catch (e) {
      return [];
    }
    if (!worker) return [];

    const texts = [];
    const preferKind = options.preferKind === "serial" ? "serial" : "imei";
    const singlePass = Boolean(options.singlePass);
    const fastOnly = Boolean(options.fastOnly);

    const runPass = async (targetCanvas, psm, timeoutMs) => {
      await worker.setParameters({ tessedit_pageseg_mode: psm });
      const res = await withTimeout(worker.recognize(targetCanvas), timeoutMs, "OCR timeout");
      const txt = (res && res.data && res.data.text) || "";
      if (txt.trim()) texts.push(txt);
      return extractCandidatesFromText(texts, { preferKind, source: "OCR" });
    };

    try {
      const roiBox = findBarcodeRegionBox(canvas);
      const roiCanvas = buildOcrPreprocessedCanvas(canvas, roiBox.found ? roiBox : null, {
        targetWidth: 1250,
        contrast: roiBox.found ? 1.8 : 1.55,
      });
      let hits = await runPass(roiCanvas, roiBox.found ? "4" : "3", 12000);

      if (!hasPrimarySatisfied(hits, preferKind) && !singlePass) {
        if (!roiBox.found) {
          const centerCanvas = buildOcrPreprocessedCanvas(canvas, roiBox, {
            targetWidth: 1250,
            contrast: 1.75,
          });
          hits = await runPass(centerCanvas, "4", 10000);
        } else {
          const fullCanvas = buildOcrPreprocessedCanvas(canvas, null, {
            targetWidth: 1400,
            contrast: 1.55,
          });
          hits = await runPass(fullCanvas, "11", 10000);
        }
      }

      if (!hasPrimarySatisfied(hits, preferKind) && !singlePass && !fastOnly) {
        const sparseCanvas = buildOcrPreprocessedCanvas(canvas, null, {
          targetWidth: 1350,
          contrast: 1.48,
        });
        hits = await runPass(sparseCanvas, "11", 9000);
      }

      if (!hits.length && !singlePass && !fastOnly) {
        for (const deg of [90, 270]) {
          const rotated = rotateCanvas(canvas, deg);
          const rotPrep = buildOcrPreprocessedCanvas(rotated, findBarcodeRegionBox(rotated), {
            targetWidth: 1200,
            contrast: 1.7,
          });
          hits = await runPass(rotPrep, "4", 9000);
          if (hits.length) break;
        }
      }
    } catch (err) {
      tessWorkerPromise = null;
    }
    return texts;
  }

  async function loadImageSourceToCanvas(source, maxDim = 1600) {
    if (typeof HTMLCanvasElement !== "undefined" && source instanceof HTMLCanvasElement) {
      return source;
    }
    let width = 0;
    let height = 0;
    let drawable = null;
    let objectUrl = "";

    const dispose = () => {
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch (e) {}
      }
      if (drawable && typeof drawable.close === "function") {
        try {
          drawable.close();
        } catch (e) {}
      }
    };

    try {
      if (typeof HTMLVideoElement !== "undefined" && source instanceof HTMLVideoElement) {
        width = source.videoWidth || source.clientWidth || 0;
        height = source.videoHeight || source.clientHeight || 0;
        drawable = source;
      } else if (typeof Blob !== "undefined" && source instanceof Blob) {
        if (typeof createImageBitmap === "function") {
          try {
            drawable = await createImageBitmap(source);
            width = drawable.width;
            height = drawable.height;
          } catch (e) {
            drawable = null;
          }
        }
        if (!drawable) {
          objectUrl = URL.createObjectURL(source);
          drawable = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("Failed to decode image"));
            img.src = objectUrl;
          });
          width = drawable.naturalWidth || drawable.width;
          height = drawable.naturalHeight || drawable.height;
        }
      } else if (typeof HTMLImageElement !== "undefined" && source instanceof HTMLImageElement) {
        drawable = source;
        width = source.naturalWidth || source.width;
        height = source.naturalHeight || source.height;
      }

      if (!drawable || !width || !height) {
        throw new Error("Image dimensions unavailable");
      }

      const scale = Math.max(width, height) > maxDim ? maxDim / Math.max(width, height) : 1;
      const cw = Math.max(1, Math.round(width * scale));
      const ch = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(drawable, 0, 0, cw, ch);
      return canvas;
    } finally {
      dispose();
    }
  }

  async function scanImage(source, options = {}) {
    const preferKind = options.preferKind === "serial" ? "serial" : "imei";
    const onStage = typeof options.onStage === "function" ? options.onStage : () => {};
    const allowOcr = options.allowOcr !== false;
    const fastOnly = Boolean(options.fastOnly);

    // 1. Native iOS Apple Vision OCR + Barcode (fastest & handles HEIC/rotated/offline in ~120ms)
    if (getNativeOcrPlugin() && (!fastOnly || allowOcr || (typeof Blob !== "undefined" && source instanceof Blob))) {
      onStage("ocr");
      try {
        const nativeOut = await tryNativeIosOcr(source, preferKind);
        if (nativeOut && nativeOut.primary) {
          return nativeOut;
        }
      } catch (e) {}
    }

    // 2. Canvas Barcode scan (Web / Browser / live stream fallback)
    onStage("barcode");
    const canvas = await loadImageSourceToCanvas(source, options.maxDim || 1600);
    const barcodeTexts = await detectBarcodesOnCanvas(canvas, { fastOnly, preferKind });
    const barcodeCandidates = extractCandidatesFromText(barcodeTexts, {
      preferKind,
      source: "Barcode",
    });

    if (hasPrimarySatisfied(barcodeCandidates, preferKind)) {
      return {
        primary: barcodeCandidates[0].value,
        candidates: barcodeCandidates,
        method: "barcode",
        rawTexts: barcodeTexts,
      };
    }

    if (!allowOcr) {
      return {
        primary: barcodeCandidates.length ? barcodeCandidates[0].value : "",
        candidates: barcodeCandidates,
        method: barcodeCandidates.length ? "barcode" : "none",
        rawTexts: barcodeTexts,
      };
    }

    // 3. OCR scan + merge with any partial barcode hits (so IMEI1 always beats SN/EID)
    onStage("ocr");
    const ocrTexts = await runOcrOnCanvas(canvas, {
      preferKind,
      singlePass: Boolean(options.singlePass),
      fastOnly,
    });
    const ocrCandidates = extractCandidatesFromText(ocrTexts, {
      preferKind,
      source: "OCR",
    });
    const combined = mergeCandidateLists([...ocrCandidates, ...barcodeCandidates], preferKind);

    return {
      primary: combined.length ? combined[0].value : "",
      candidates: combined,
      method: ocrCandidates.length ? "ocr" : barcodeCandidates.length ? "barcode" : "none",
      rawTexts: [...barcodeTexts, ...ocrTexts],
    };
  }

  return {
    repairOcrImeiToken,
    stitchSplitImeiLines,
    preprocessOcrText,
    looksLikeIccidOrEid,
    isLikelySerial,
    extractCandidatesFromText,
    scanImage,
    detectBarcodesOnCanvas,
    getTesseractWorker,
  };
});
