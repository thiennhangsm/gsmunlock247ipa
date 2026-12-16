(function (root) {
  function roundedRectPoint(t, w, h, r) {
    const straightX = w - 2 * r;
    const straightY = h - 2 * r;
    const arcLen = (Math.PI * r) / 2;
    const perimeter = 2 * straightX + 2 * straightY + 4 * arcLen;
    let d = ((t % 1) + 1) % 1 * perimeter;

    const cxLeft = -w / 2 + r;
    const cxRight = w / 2 - r;
    const cyTop = -h / 2 + r;
    const cyBot = h / 2 - r;

    if (d < straightX) {
      return { x: cxLeft + d, y: -h / 2, nx: 0, ny: -1 };
    }
    d -= straightX;
    if (d < arcLen) {
      const a = -Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
      return { x: cxRight + Math.cos(a) * r, y: cyTop + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
    }
    d -= arcLen;
    if (d < straightY) {
      return { x: w / 2, y: cyTop + d, nx: 1, ny: 0 };
    }
    d -= straightY;
    if (d < arcLen) {
      const a = (d / arcLen) * (Math.PI / 2);
      return { x: cxRight + Math.cos(a) * r, y: cyBot + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
    }
    d -= arcLen;
    if (d < straightX) {
      return { x: cxRight - d, y: h / 2, nx: 0, ny: 1 };
    }
    d -= straightX;
    if (d < arcLen) {
      const a = Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
      return { x: cxLeft + Math.cos(a) * r, y: cyBot + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
    }
    d -= arcLen;
    if (d < straightY) {
      return { x: -w / 2, y: cyBot - d, nx: -1, ny: 0 };
    }
    d -= straightY;
    const a = Math.PI + (d / arcLen) * (Math.PI / 2);
    return { x: cxLeft + Math.cos(a) * r, y: cyTop + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  }

  function colorForAngle(u) {
    const stops = [
      [0.0, [255, 77, 141]],   // Pink
      [0.24, [255, 177, 90]],  // Amber
      [0.52, [76, 195, 255]],  // Cyan
      [0.78, [169, 107, 255]], // Violet
      [1.0, [255, 77, 141]],   // Pink wrap
    ];
    const t = ((u % 1) + 1) % 1;
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i];
      const [t1, c1] = stops[i + 1];
      if (t >= t0 && t <= t1) {
        const f = (t - t0) / (t1 - t0);
        const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
        const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
        const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
        return `${r}, ${g}, ${b}`;
      }
    }
    return "255, 77, 141";
  }

  function createParticlePhone(canvas) {
    let raf = 0;
    let running = false;
    let particles = [];
    const reducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

    function initParticles() {
      particles = [];
      const count = 240;
      for (let i = 0; i < count; i++) {
        particles.push({
          t: i / count + (Math.random() - 0.5) * 0.004,
          speed: 0.065 + Math.random() * 0.03,
          radial: (Math.random() - 0.5) * 5.2,
          size: 0.8 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.42 + Math.random() * 0.52,
          sparkle: i % 10 === 0,
        });
      }
    }

    function resize() {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 220;
      const h = rect.height || 176;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    let lastTs = 0;
    function frame(ts) {
      if (!running || !canvas) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const ctx = canvas.getContext("2d");
      const rect = canvas.getBoundingClientRect();
      const cw = rect.width || 220;
      const ch = rect.height || 176;
      ctx.clearRect(0, 0, cw, ch);

      const cx = cw / 2;
      const cy = ch / 2;
      const ph = Math.max(122, Math.min(164, Math.round(ch * 0.86)));
      const pw = Math.round(ph * 0.58);
      const pr = Math.round(pw * 0.24);
      const time = ts * 0.001;
      const isLight = typeof document !== "undefined" && document.documentElement.dataset.theme === "light";

      ctx.save();
      ctx.translate(cx, cy);

      // Balanced ambient radial glow behind compact silhouette
      const glowTop = ctx.createRadialGradient(0, -ph * 0.28, 6, 0, -ph * 0.28, 96);
      glowTop.addColorStop(0, isLight ? "rgba(255, 77, 141, 0.16)" : "rgba(255, 77, 141, 0.24)");
      glowTop.addColorStop(0.55, "rgba(255, 177, 90, 0.08)");
      glowTop.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glowTop;
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);

      const glowBot = ctx.createRadialGradient(0, ph * 0.3, 6, 0, ph * 0.3, 96);
      glowBot.addColorStop(0, isLight ? "rgba(76, 195, 255, 0.16)" : "rgba(76, 195, 255, 0.22)");
      glowBot.addColorStop(0.55, "rgba(169, 107, 255, 0.08)");
      glowBot.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glowBot;
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);

      // Subtle inner glass frame with live scan beam
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-pw / 2, -ph / 2, pw, ph, pr);
      ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.86)" : "rgba(12, 13, 21, 0.82)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = isLight ? "rgba(20, 22, 40, 0.12)" : "rgba(255, 255, 255, 0.1)";
      ctx.stroke();
      ctx.clip();

      if (!reducedMotion) {
        const sweep = Math.sin(time * 2.1) * 0.5 + 0.5;
        const beamY = -ph / 2 + sweep * ph;
        const beamGrad = ctx.createLinearGradient(0, beamY - 22, 0, beamY + 22);
        beamGrad.addColorStop(0, "rgba(76, 195, 255, 0)");
        beamGrad.addColorStop(0.5, isLight ? "rgba(255, 77, 141, 0.16)" : "rgba(76, 195, 255, 0.18)");
        beamGrad.addColorStop(1, "rgba(255, 77, 141, 0)");
        ctx.fillStyle = beamGrad;
        ctx.fillRect(-pw / 2, beamY - 22, pw, 44);
      }
      ctx.restore();

      // Orbital energy ring around center core
      const orbitR = Math.min(pw, ph) * 0.44;
      ctx.save();
      ctx.rotate(reducedMotion ? 0 : time * 1.15);
      ctx.beginPath();
      ctx.arc(0, 0, orbitR, 0, Math.PI * 1.4);
      ctx.strokeStyle = isLight ? "rgba(255, 77, 141, 0.34)" : "rgba(76, 195, 255, 0.38)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Particle trace along rounded perimeter
      ctx.globalCompositeOperation = isLight ? "source-over" : "lighter";
      const motionScale = reducedMotion ? 0.12 : 1;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.t = (p.t + dt * p.speed * motionScale) % 1;
        const pt = roundedRectPoint(p.t, pw, ph, pr);
        const wave = Math.sin(time * 2.6 + p.phase + p.t * 12) * 1.8 * motionScale;
        const offset = p.radial + wave;
        const px = pt.x + pt.nx * offset;
        const py = pt.y + pt.ny * offset;

        const rgb = colorForAngle(p.t + time * 0.08);
        const twinkle = 0.52 + 0.48 * Math.sin(time * 3.8 + p.phase);
        const alpha = p.alpha * twinkle;

        if (p.sparkle) {
          const halo = ctx.createRadialGradient(px, py, 0, px, py, p.size * 3.6);
          halo.addColorStop(0, `rgba(${rgb}, ${alpha})`);
          halo.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 3.6, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, alpha + 0.14)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (!reducedMotion) {
        raf = requestAnimationFrame(frame);
      }
    }

    return {
      start() {
        if (running) return;
        running = true;
        lastTs = 0;
        if (!particles.length) initParticles();
        resize();
        raf = requestAnimationFrame(frame);
      },
      stop() {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      },
      resize,
    };
  }

  function revealSummaryText(el, fullText) {
    if (!el) return;
    const text = String(fullText || "");
    el.classList.remove("reveal-done");
    el.textContent = "";
    const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || text.length > 360) {
      el.textContent = text;
      el.classList.add("reveal-done");
      return;
    }
    const words = text.split(" ");
    let idx = 0;
    const timer = setInterval(() => {
      if (!el.isConnected) {
        clearInterval(timer);
        return;
      }
      idx = Math.min(words.length, idx + 3);
      el.textContent = words.slice(0, idx).join(" ");
      if (idx >= words.length) {
        clearInterval(timer);
        el.classList.add("reveal-done");
      }
    }, 32);
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text || "").split(/\s+/);
    let line = "";
    let curY = y;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, curY);
        line = words[i];
        curY += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, curY);
      curY += lineHeight;
    }
    return curY;
  }

  function exportResultCardPng(item, parsed, opts = {}) {
    const fields = parsed && Array.isArray(parsed.fields) ? parsed.fields.slice(0, 18) : [];
    const width = 840;
    const baseHeight = 420 + fields.length * 44;
    const height = Math.max(540, baseHeight);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#0b0b12");
    bg.addColorStop(1, "#07070c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Top radial accent
    const aura = ctx.createRadialGradient(width / 2, 110, 10, width / 2, 110, 320);
    const toneColor =
      parsed.verdict.tone === "clear"
        ? "61, 222, 138"
        : parsed.verdict.tone === "alert"
          ? "255, 107, 107"
          : parsed.verdict.tone === "caution"
            ? "255, 177, 90"
            : "76, 195, 255";
    aura.addColorStop(0, `rgba(${toneColor}, 0.22)`);
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, 400);

    // Header brand & circular emblem
    const brandImg = typeof document !== "undefined" ? document.querySelector(".mark img") : null;
    if (brandImg && brandImg.complete && brandImg.naturalWidth > 0) {
      ctx.drawImage(brandImg, 52, 34, 34, 34);
    }
    ctx.fillStyle = "#9b9ba6";
    ctx.font = "600 18px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText("iUNLOCK SERVICE · DEVICE REPORT", brandImg && brandImg.complete ? 96 : 52, 57);

    // Title
    ctx.fillStyle = "#f5f5f7";
    ctx.font = "700 34px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(parsed.deviceTitle || item.service || "Device Report", 52, 114);

    // Subline (truncate cleanly inside 736px canvas width)
    const shownId = opts.masked && item.identifier.length > 6
      ? "•••• " + item.identifier.slice(-4)
      : item.identifier;
    ctx.fillStyle = "#9b9ba6";
    ctx.font = "500 19px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    const subPrefix = String(item.service || "Service");
    const subFull = `${subPrefix.length > 48 ? subPrefix.slice(0, 47) + "…" : subPrefix}  ·  ${shownId}`;
    ctx.fillText(subFull, 52, 148, width - 104);

    // Verdict Pill
    ctx.fillStyle = `rgba(${toneColor}, 0.16)`;
    ctx.beginPath();
    ctx.roundRect(52, 172, 340, 44, 22);
    ctx.fill();
    ctx.strokeStyle = `rgba(${toneColor}, 0.55)`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = `rgb(${toneColor})`;
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(`●  ${parsed.verdict.title}`, 74, 200);

    // Summary
    ctx.fillStyle = "#d0d0da";
    ctx.font = "400 19px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    let y = wrapCanvasText(ctx, parsed.summary || "", 52, 256, width - 104, 28) + 20;

    // Divider
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.beginPath();
    ctx.moveTo(52, y);
    ctx.lineTo(width - 52, y);
    ctx.stroke();
    y += 28;

    // Key-value rows
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.015)";
      ctx.beginPath();
      ctx.roundRect(52, y - 24, width - 104, 38, 10);
      ctx.fill();

      ctx.fillStyle = "#9b9ba6";
      ctx.font = "500 18px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(String(f.key).slice(0, 34), 68, y + 2);

      const valColor =
        f.tone === "good"
          ? "#3dde8a"
          : f.tone === "bad"
            ? "#ff6b6b"
            : f.tone === "warn"
              ? "#ffb15a"
              : "#f5f5f7";
      ctx.fillStyle = valColor;
      ctx.font = "600 18px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(String(f.value).slice(0, 36), width - 68, y + 2);
      ctx.textAlign = "left";
      y += 44;
    }

    // Footer
    ctx.fillStyle = "#6d6d78";
    ctx.font = "500 16px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    const exportLocale =
      typeof document !== "undefined" && document.documentElement && document.documentElement.lang === "vi"
        ? "vi-VN"
        : "en-US";
    ctx.fillText(`Checked ${new Date(item.at || Date.now()).toLocaleString(exportLocale)}  ·  iUnlock Service (iunlockteam.com)`, 52, height - 30);

    return canvas.toDataURL("image/png");
  }

  root.IUnlockEffects = {
    createParticlePhone,
    revealSummaryText,
    exportResultCardPng,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
