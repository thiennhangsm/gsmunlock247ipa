(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.IUnlockReportParser = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const CATEGORY_ORDER = [
    "activation",
    "network",
    "warranty",
    "identity",
    "other",
  ];

  const CATEGORY_META = {
    activation: { title: "ACTIVATION LOCKS", tone: "amber" },
    network: { title: "NETWORK & CARRIER", tone: "blue" },
    warranty: { title: "WARRANTY & COVERAGE", tone: "green" },
    identity: { title: "DEVICE IDENTITY", tone: "violet" },
    other: { title: "ADDITIONAL DETAILS", tone: "pink" },
  };

  const SAMPLES = {
    clean: {
      label: "Clean iPhone 15",
      service: "All-in-one (Check Ultimate)",
      identifier: "353551774800341",
      raw: [
        "Model: iPhone 15 128GB Blue",
        "Model Number: A2846",
        "Part Number: MTP03LL/A",
        "IMEI: 353551774800341",
        "IMEI2: 353551774800982",
        "Serial Number: K9X4M2P8Q1",
        "Find My iPhone: OFF",
        "iCloud Status: Clean",
        "Carrier: US Reseller Flex Policy",
        "SIM-Lock: Unlocked",
        "Purchase Country: United States",
        "Estimated Purchase Date: 2024-01-11",
        "Warranty Status: Out Of Warranty",
        "Coverage End Date: 2025-01-11",
        "Replaced Device: No",
      ].join("\n"),
    },
    alert: {
      label: "Locked / Lost iPhone",
      service: "MDM On/Off + FMI Check S1 - [IMEI/SN]",
      identifier: "352996433225037",
      raw: [
        "Model Description: iPhone 15 Pro Max 256GB Natural Titanium",
        "IMEI: 352996433225037",
        "Serial Number: H4T7W9L2Q8",
        "Find My iPhone: ON",
        "iCloud Status: Lost",
        "Device Management (MDM): ON",
        "Blacklist Status: Blacklisted",
        "Carrier: AT&T USA",
        "SIM-Lock: Locked",
        "Warranty Status: Active",
      ].join("\n"),
    },
    gsx: {
      label: "Apple GSX Report",
      service: "Apple GSX Full Report + MDM Status",
      identifier: "356789101234567",
      raw: [
        "Model: iPhone 16 Pro 256GB Desert Titanium",
        "IMEI: 356789101234567",
        "Serial Number: G9K2L5N8P3",
        "Part Number: MYNG3VN/A",
        "Find My iPhone: OFF",
        "iCloud Status: Clean",
        "MDM Status: OFF (Not Enrolled)",
        "Sold By: FPT RETAIL / APPLE AUTHORIZED",
        "Purchase Country: Vietnam",
        "Purchase Date: 2025-10-04",
        "Coverage Status: AppleCare+ Active",
        "Coverage End Date: 2027-10-03",
        "SIM-Lock: Unlocked",
        "Next Tether Policy: Unlocked",
        "Case History: 0 Repair Cases",
      ].join("\n"),
    },
    android: {
      label: "Xiaomi / Android Check",
      service: "Xiaomi Info & Clean/Lost Status",
      identifier: "865432051234561",
      raw: [
        "Model: Xiaomi 14 Ultra 512GB Black",
        "IMEI: 865432051234561",
        "IMEI2: 865432051234579",
        "Serial Number: 54321/A8901234",
        "Mi Cloud / Find Device: OFF",
        "Blacklist Status: Clean",
        "Purchase Country: Singapore",
        "Warranty Status: Active",
        "Activation Date: 2025-06-18",
      ].join("\n"),
    },
  };

  function decodeEntities(str) {
    return String(str || "")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#039;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ");
  }

  function stripDecor(str) {
    return String(str || "")
      .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function extractAppleImageUrl(text) {
    const raw = String(text || "");
    const imgMatch = raw.match(/<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/i);
    if (imgMatch) return imgMatch[1];
    const m = raw.match(/https:\/\/cdsassets\.apple\.com\/[^\s"'<>]+/i);
    return m ? m[0] : "";
  }

  function extractPairsFromHtml(html) {
    const pairs = [];
    const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let tr;
    while ((tr = trRe.exec(html))) {
      const cells = [];
      const cellRe = /<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi;
      let cell;
      while ((cell = cellRe.exec(tr[1]))) {
        cells.push(decodeEntities(cell[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim());
      }
      if (cells.length >= 2 && cells[0]) {
        pairs.push({ key: cells[0], value: cells.slice(1).join(" · ") });
      }
    }
    if (pairs.length) return pairs;

    const plain = decodeEntities(
      String(html)
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    );
    return extractPairsFromPlain(plain);
  }

  function flattenObject(obj, prefix, out) {
    if (!obj || typeof obj !== "object") return;
    if (Array.isArray(obj)) {
      if (obj.every((v) => typeof v !== "object" || v === null)) {
        out.push({ key: prefix || "Items", value: obj.join(", ") });
      } else {
        obj.forEach((item, idx) => flattenObject(item, prefix ? `${prefix} #${idx + 1}` : `Item #${idx + 1}`, out));
      }
      return;
    }
    Object.entries(obj).forEach(([k, v]) => {
      if (/image|img|icon|photo/i.test(k) && typeof v === "string" && /^https?:/i.test(v)) return;
      const key = prefix ? `${prefix} · ${k}` : k;
      if (v === null || v === undefined || v === "") return;
      if (typeof v === "object") flattenObject(v, key, out);
      else out.push({ key: String(key), value: String(v) });
    });
  }

  function extractPairsFromPlain(raw) {
    const lines = String(raw || "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const pairs = [];
    for (const line of lines) {
      const cleanLine = line.replace(/^[\-\*\u2022\s]+/, "").trim();
      if (!cleanLine) continue;
      const match = cleanLine.match(/^([^:=]{1,64}?)\s*(?::(?!\/\/)|=)\s*(.+)$/);
      if (match) {
        const key = stripDecor(match[1]);
        const value = decodeEntities(match[2]).trim();
        if (key && value) pairs.push({ key, value });
      } else if (pairs.length && !/:/.test(cleanLine) && cleanLine.length < 140) {
        pairs.push({ key: "Note", value: cleanLine });
      } else {
        pairs.push({ key: "Detail", value: cleanLine });
      }
    }
    return pairs;
  }

  function extractRawPairs(rawInput) {
    if (!rawInput) return { pairs: [], imageUrl: "" };
    if (typeof rawInput === "object" && !Array.isArray(rawInput)) {
      const out = [];
      flattenObject(rawInput, "", out);
      return { pairs: out, imageUrl: "" };
    }
    const text = String(rawInput).trim();
    if (!text) return { pairs: [], imageUrl: "" };
    const imageUrl = extractAppleImageUrl(text);

    if ((text.startsWith("{") && text.endsWith("}")) || (text.startsWith("[") && text.endsWith("]"))) {
      try {
        const parsed = JSON.parse(text);
        const out = [];
        flattenObject(parsed, "", out);
        if (out.length) return { pairs: out, imageUrl };
      } catch (e) {}
    }

    if (/<(?:table|tr|td|th|br|div|p)\b/i.test(text)) {
      const htmlPairs = extractPairsFromHtml(text);
      if (htmlPairs.length) return { pairs: htmlPairs, imageUrl };
    }

    return { pairs: extractPairsFromPlain(text), imageUrl };
  }

  function classifyField(key, value) {
    const k = String(key || "").toLowerCase();
    const v = String(value || "").toLowerCase();

    if (/find\s*my|fmi|activation\s*lock|icloud|lost\s*mode|mdm|device\s*management|dep\b|supervis|knox|kg\s*status|mi\s*cloud|frp|reactivation/.test(k)) {
      let role = "other_lock";
      if (/find\s*my|fmi|activation\s*lock/.test(k)) role = "fmi";
      else if (/lost|icloud\s*status|clean\/lost/.test(k)) role = "lost";
      else if (/mdm|device\s*management|dep\b|supervis/.test(k)) role = "mdm";
      else if (/knox|kg/.test(k)) role = "knox";
      else if (/mi\s*cloud|find\s*device/.test(k)) role = "micloud";
      return { category: "activation", role };
    }

    if (/carrier|sim[\s-]*lock|simlock|network|tether|blacklist|gsma|sold\s*by|country|region/.test(k)) {
      let role = "network_other";
      if (/sim[\s-]*lock|simlock|tether/.test(k)) role = "simlock";
      else if (/blacklist|gsma/.test(k)) role = "blacklist";
      else if (/carrier|network/.test(k)) role = "carrier";
      else if (/country|region|sold\s*by/.test(k)) role = "region";
      return { category: "network", role };
    }

    if (/warranty|coverage|purchase\s*date|applecare|repair|support|replaced|replacement|demo|loaner|refurb|activation\s*date/.test(k)) {
      let role = "warranty_other";
      if (/warranty|coverage\s*status|repairs/.test(k)) role = "warranty";
      else if (/coverage\s*end|expir/.test(k)) role = "coverage_end";
      else if (/purchase\s*date|activation\s*date/.test(k)) role = "purchase_date";
      else if (/replaced|replacement|demo|loaner|refurb/.test(k)) role = "device_origin";
      return { category: "warranty", role };
    }

    if (/^model|product\s*desc|device\s*name|storage|capacity|color|finish|part\s*number|mpn|config\s*code|\bimei|\bmeid|\beid\b|\bserial|\bsn\b/.test(k)) {
      let role = "identity_other";
      if (/imei|meid|serial|\bsn\b|\beid\b/.test(k)) role = "copyable_id";
      else if (/model\s*number|\ba\d{4}\b/.test(k) || /^a\d{4}$/i.test(v)) role = "model_code";
      else if (/model|product\s*desc|device/.test(k)) role = "model";
      else if (/storage|capacity/.test(k)) role = "storage";
      else if (/color|finish/.test(k)) role = "color";
      else if (/mpn|part\s*number/.test(k)) role = "mpn";
      return { category: "identity", role };
    }

    return { category: "other", role: "extra" };
  }

  function evaluateTone(key, value, role) {
    const v = stripDecor(value).toLowerCase();
    const k = String(key || "").toLowerCase();

    if (!v || v === "-" || v === "—" || /not\s*included|n\/a|unknown/.test(v)) {
      return "muted";
    }

    if (role === "copyable_id" || role === "model" || role === "model_code" || role === "storage" || role === "color" || role === "mpn" || role === "region" || role === "purchase_date" || role === "coverage_end") {
      return "neutral";
    }

    if (role === "fmi" || role === "mdm" || role === "knox" || role === "micloud") {
      if (/\b(off|clean|no|false|not\s*enrolled|disabled|inactive|none|unlocked)\b/.test(v)) return "good";
      if (/\b(on|lost|locked|enrolled|supervised|active|enabled|true|yes)\b/.test(v)) return "bad";
      return "neutral";
    }

    if (role === "lost" || role === "blacklist") {
      if (/\b(clean|clear|not\s*lost|not\s*blacklisted|no|off|false|normal)\b/.test(v)) return "good";
      if (/\b(lost|erased|stolen|blacklisted|barred|blocked|fraud|unpaid)\b/.test(v)) return "bad";
      return "neutral";
    }

    if (role === "simlock") {
      if (/\b(unlocked|sim[\s-]*free|off|no|never\s*lock)\b/.test(v)) return "good";
      if (/\b(locked|carrier\s*locked|on|yes)\b/.test(v) && !/unlocked/.test(v)) return "warn";
      return "neutral";
    }

    if (role === "carrier") {
      if (/unlocked|sim[\s-]*free|multi[\s-]*mode|flex\s*policy/.test(v)) return "good";
      return "neutral";
    }

    if (role === "warranty") {
      if (/\b(active|covered|applecare|valid|in\s*warranty)\b/.test(v)) return "good";
      if (/\b(expired|out\s*of\s*warranty|none)\b/.test(v)) return "warn";
      return "neutral";
    }

    if (role === "device_origin") {
      if (/\b(no|false|original|none)\b/.test(v)) return "good";
      if (/\b(yes|true|replaced|refurbished|demo|loaner)\b/.test(v)) return "warn";
      return "neutral";
    }

    if (/status|lock/.test(k)) {
      if (/\b(clean|clear|unlocked|off|no|not\s*enrolled)\b/.test(v)) return "good";
      if (/\b(lost|stolen|blacklisted|locked|on)\b/.test(v)) return "bad";
    }

    return "neutral";
  }

  function detectColorTheme(text) {
    const s = String(text || "").toLowerCase();
    if (/blue|sierra|pacific|ultramarine|sky/.test(s)) return "blue";
    if (/pink|rose/.test(s)) return "pink";
    if (/desert|gold|amber|bronze/.test(s)) return "gold";
    if (/natural\s*titanium|titanium|silver|white|starlight/.test(s)) return "silver";
    if (/black|midnight|space\s*gray|graphite|obsidian/.test(s)) return "black";
    if (/green|alpine|mint|teal/.test(s)) return "green";
    if (/purple|lavender/.test(s)) return "purple";
    if (/red|product\s*red|coral/.test(s)) return "red";
    return "default";
  }

  function parseReport(rawInput, context = {}) {
    const { pairs, imageUrl } = extractRawPairs(rawInput);
    const fields = pairs.map((p) => {
      const cls = classifyField(p.key, p.value);
      const tone = evaluateTone(p.key, p.value, cls.role);
      const copyable =
        cls.role === "copyable_id" ||
        cls.role === "mpn" ||
        cls.role === "model_code" ||
        /\b(username|password|user|pass|login|activation\s*code|unlock\s*code|license|token|auth\s*key|pin|ecid|udid)\b/i.test(p.key);
      return {
        key: p.key,
        value: p.value,
        category: cls.category,
        role: cls.role,
        tone,
        copyable,
      };
    });

    // Preserve exact order returned by upstream API instead of re-sorting by hardcoded categories.
    const sections = fields.length
      ? [
          {
            id: "api",
            title: "API RESULT",
            tone: "neutral",
            items: fields,
          },
        ]
      : [];

    const findRole = (role) => fields.find((f) => f.role === role);
    const modelField = findRole("model");
    const storageField = findRole("storage");
    const colorField = findRole("color");
    const modelCodeField = findRole("model_code");
    const serialField = fields.find((f) => /\b(serial|sn)\b/i.test(f.key));
    const imeiField = fields.find((f) => /^imei$/i.test(f.key.trim()));

    let deviceTitle = modelField ? modelField.value : "";
    if (deviceTitle && storageField && !deviceTitle.toLowerCase().includes(storageField.value.toLowerCase())) {
      deviceTitle += " " + storageField.value;
    }
    if (deviceTitle && colorField && !deviceTitle.toLowerCase().includes(colorField.value.toLowerCase())) {
      deviceTitle += " " + colorField.value;
    }
    if (!deviceTitle) {
      deviceTitle = context.service || "Device Report";
    }

    const colorHintText = [deviceTitle, colorField ? colorField.value : ""].join(" ");
    const deviceTone = detectColorTheme(colorHintText);

    const badFields = fields.filter((f) => f.tone === "bad");
    const warnFields = fields.filter((f) => f.tone === "warn");
    const goodFields = fields.filter((f) => f.tone === "good");

    let verdict;
    if (!fields.length) {
      verdict = { tone: "info", title: "Waiting for report", badge: "PENDING" };
    } else if (badFields.length > 0) {
      const topIssue = badFields[0];
      verdict = {
        tone: "alert",
        title: badFields.length === 1 ? `${topIssue.key}: ${topIssue.value}` : `${badFields.length} issues detected`,
        badge: "ALERT",
      };
    } else if (warnFields.some((f) => f.role === "simlock" || f.role === "device_origin")) {
      verdict = {
        tone: "caution",
        title: "Review carrier or origin",
        badge: "NOTICE",
      };
    } else if (goodFields.length > 0) {
      verdict = {
        tone: "clear",
        title: "No issues found",
        badge: "CLEAR",
      };
    } else {
      verdict = {
        tone: "info",
        title: "Device specs ready",
        badge: "INFO",
      };
    }

    const summary = buildSummary(fields, badFields, warnFields);

    return {
      ok: fields.length > 0,
      imageUrl: imageUrl || context.deviceImageUrl || "",
      deviceTitle,
      deviceTone,
      modelCode: modelCodeField ? modelCodeField.value : "",
      identifier: (imeiField && imeiField.value) || context.identifier || "",
      serial: serialField ? serialField.value : "",
      verdict,
      summary,
      fields,
      sections,
    };
  }

  function buildSummary(fields, badFields, warnFields) {
    if (!fields.length) return "Paste or run a check to see structured device insights.";
    const parts = [];
    const fmi = fields.find((f) => f.role === "fmi");
    const lost = fields.find((f) => f.role === "lost");
    const mdm = fields.find((f) => f.role === "mdm");
    const simlock = fields.find((f) => f.role === "simlock");
    const blacklist = fields.find((f) => f.role === "blacklist");
    const knox = fields.find((f) => f.role === "knox");
    const warranty = fields.find((f) => f.role === "warranty");
    const coverageEnd = fields.find((f) => f.role === "coverage_end");

    if (fmi) parts.push(fmi.tone === "good" ? "Activation Lock is off" : `Activation Lock is ${fmi.value}`);
    if (lost) parts.push(lost.tone === "good" ? "not reported lost" : `iCloud status is ${lost.value}`);
    if (simlock) parts.push(simlock.tone === "good" ? "network-unlocked" : `SIM-lock is ${simlock.value}`);
    if (knox) parts.push(`Knox Guard is ${knox.value}`);
    if (mdm) parts.push(mdm.tone === "good" ? "no MDM enrollment" : `MDM is ${mdm.value}`);
    if (blacklist) parts.push(blacklist.tone === "good" ? "GSMA clean" : `blacklist reported as ${blacklist.value}`);

    let text = parts.length
      ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) + (parts.length > 1 ? ", " + parts.slice(1).join(", ") : "") + "."
      : `${fields.length} report field${fields.length === 1 ? "" : "s"} parsed.`;

    if (coverageEnd) {
      text += ` Coverage: ${coverageEnd.value}.`;
    } else if (warranty && !parts.some((p) => p.includes("warranty"))) {
      text += ` Warranty: ${warranty.value}.`;
    }

    if (badFields.length && !parts.length) {
      text = `${badFields.map((f) => `${f.key}: ${f.value}`).join(", ")}.`;
    } else if (warnFields.length && !parts.length) {
      text = `${warnFields.map((f) => `${f.key}: ${f.value}`).join(", ")}.`;
    }

    return text;
  }

  return {
    CATEGORY_ORDER,
    CATEGORY_META,
    SAMPLES,
    parseReport,
    extractRawPairs,
    classifyField,
    evaluateTone,
    detectColorTheme,
  };
});
