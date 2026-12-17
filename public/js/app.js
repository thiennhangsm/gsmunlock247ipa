const { analyzeIdentifier, maskTail, maskMiddle } = window.IUnlockIdentifier;
const { parseReport, SAMPLES } = window.IUnlockReportParser;
const I18n = window.IUnlockI18n;
const ApiClient = window.IUnlockApi;
const Scanner = window.IUnlockScanner;
const Biometric = window.IUnlockBiometric;
const { createParticlePhone, revealSummaryText, exportResultCardPng } = window.IUnlockEffects;

window.__deferredInstallPrompt = window.__deferredInstallPrompt || null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.__deferredInstallPrompt = e;
});

const $ = (id) => document.getElementById(id);

function isNativeAppRuntime() {
  return Boolean(ApiClient && typeof ApiClient.isNativeCapacitor === "function" && ApiClient.isNativeCapacitor());
}

function isAppStoreSafeService(svc) {
  if (!svc || typeof svc !== "object") return false;
  const hay = [svc.title, svc.group, svc.category, svc.description].filter(Boolean).join(" ").toLowerCase();
  const isPureLookup = /\b(check|checker|status|lookup|info|warranty|gsx|carrier|blacklist|gsma|sold by|specs|model)\b/i.test(hay);
  const hasBypassAction = /\b(bypass|remove|removal|fmi\s*off|icloud\s*off|activation\s*lock\s*off|frp|mdm\s*bypass|passcode\s*bypass|jailbreak|unbar|clean\s*imei|relock)\b/i.test(hay);
  if (hasBypassAction) return false;
  const hasUnlockWord = /\b(unlock|network\s*unlock|carrier\s*unlock|sim\s*unlock)\b/i.test(hay);
  if (hasUnlockWord && !isPureLookup) return false;
  return true;
}

function filterServicesForAppStore(services) {
  return Array.isArray(services) ? services : [];
}

function applyNativeAppBranding() {
  if (!isNativeAppRuntime()) return;
  document.title = "GsmUnlock247";
  const wordmarkHtml = `GsmUnlock<span class="brand-accent">247</span>`;
  document.querySelectorAll(".splash-title, #auth h1, .home-brand-title, .drawer-brand-txt strong, #privacy h2").forEach((el) => {
    el.innerHTML = wordmarkHtml;
  });
  if ($("splashKicker")) $("splashKicker").innerHTML = "<b>◆</b> GSMUNLOCK247 · CLIENT";
  document.querySelectorAll(".drawer-ver, .src").forEach((el) => {
    el.textContent = "GsmUnlock247";
  });
}

async function shareOrDownloadBlob({ blob, fileName, title, text, toastKey } = {}) {
  if (!blob) return false;
  const safeName = fileName || "gsmunlock247-export.dat";
  const file = typeof File === "function" ? new File([blob], safeName, { type: blob.type || "application/octet-stream" }) : null;
  if (file && navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    try {
      await navigator.share({ files: [file], title: title || "GsmUnlock247", text: text || "" });
      if (toastKey) showToast(t(toastKey));
      return true;
    } catch (err) {
      if (err && err.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  if (toastKey) showToast(t(toastKey));
  return true;
}

const ICONS = {
  moon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 13.5A7.5 7.5 0 0 1 10.5 5a7.5 7.5 0 1 0 8.5 8.5Z"/><path d="M18 4v3M16.5 5.5h3"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  system: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M10.5 6h3"/><circle cx="12" cy="17.8" r=".8" fill="currentColor" stroke="none"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.82-.33 1.7 1.7 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .33-1.82 1.7 1.7 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.33 1.82 1.7 1.7 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M20 8V6a2 2 0 0 0-2-2h-2M4 16v2a2 2 0 0 0 2 2h2M20 16v2a2 2 0 0 1-2 2h-2"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  photo: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M21 15l-4.5-4.5L7 20"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  shieldCheck: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v6c0 4.9 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.6 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>`,
  clear: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.2 0 10 7 10 7a16.8 16.8 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.8 7 10 7a10.4 10.4 0 0 0 4.4-1"/><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2"/><path d="M3 3l18 18"/></svg>`,
  info: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4.5"/><circle cx="12" cy="8.2" r="1" fill="currentColor" stroke="none"/></svg>`,
  search: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16.2 16.2 4.3 4.3"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 8.5 4.2-8.5 4.3-8.5-4.3L12 3.5Z"/><path d="m3.5 12 8.5 4.2 8.5-4.2"/><path d="m3.5 16.3 8.5 4.2 8.5-4.2"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="11" width="15" height="9.5" rx="2.5"/><path d="M8 11V7.8a4 4 0 0 1 8 0V11"/></svg>`,
  user: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.8"/><path d="M5 19.5a7 7 0 0 1 14 0"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7 7.5 5.5L19.5 7"/></svg>`,
  key: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="14" r="3.5"/><path d="M11 11.5 19.5 4M16.5 6.5l2.5 2.5"/></svg>`,
  changeKey: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="3"/><path d="m9.8 13.2 4.9-4.9M13.2 9.8l1.9 1.9"/><path d="M14.5 4.2A7 7 0 0 1 20.5 11"/><path d="M21 8v3.2h-3.2"/></svg>`,
  history: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5"/><path d="M3.5 4v4.5H8"/><path d="M12 8v4.2l2.8 1.6"/></svg>`,
  paste: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="5" width="12" height="16" rx="2.5"/><path d="M9.5 5V3.8A1.3 1.3 0 0 1 10.8 2.5h2.4a1.3 1.3 0 0 1 1.3 1.3V5"/><path d="M9.5 11.5h5M9.5 15.5h3.5"/></svg>`,
  share: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5v11"/><path d="m7.5 8 4.5-4.5L16.5 8"/><path d="M5 13.5v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>`,
  back: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  download: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5v11.5"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M4.5 18.5h15"/></svg>`,
  install: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M12 8v6"/><path d="m9.5 11.8 2.5 2.5 2.5-2.5"/></svg>`,
  apple: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16.52 12.68c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.34-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76-1.46.02-2.82.86-3.57 2.17-1.54 2.66-.4 6.58 1.09 8.74.73 1.05 1.59 2.23 2.72 2.19 1.1-.04 1.52-.7 2.85-.7 1.32 0 1.7.7 2.86.67 1.19-.02 1.94-1.06 2.66-2.12.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.29-.88-2.31-3.48ZM14.35 6.23c.6-.73 1.01-1.74.9-2.75-.87.04-1.93.58-2.55 1.31-.55.64-1.04 1.67-.91 2.66.97.08 1.96-.49 2.56-1.22Z"/></svg>`,
  android: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16.61 7.64 18 5.24a.48.48 0 0 0-.17-.65.48.48 0 0 0-.65.17l-1.42 2.46A8.6 8.6 0 0 0 12 6.45c-1.37 0-2.66.28-3.76.77L6.82 4.76a.48.48 0 0 0-.65-.17.48.48 0 0 0-.17.65l1.39 2.4C5.1 8.88 3.6 11.11 3.44 13.75h17.12c-.16-2.64-1.66-4.87-3.95-6.11ZM9.1 11.4a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7Zm5.8 0a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7ZM4 14.95v4.3c0 .69.56 1.25 1.25 1.25h13.5c.69 0 1.25-.56 1.25-1.25v-4.3H4Z"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 12a8.5 8.5 0 1 1-2.5-6l2.5 2.5"/><path d="M20.5 4v4.5H16"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7h15"/><path d="M9.5 4h5"/><path d="M7 7v11.5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><circle cx="12" cy="16" r="1" fill="currentColor" stroke="none"/></svg>`,
  chevronDown: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`,
  signal: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17.5a10 10 0 0 1 14 0"/><path d="M8.2 14.5a5.6 5.6 0 0 1 7.6 0"/><circle cx="12" cy="18" r="1.1" fill="currentColor" stroke="none"/></svg>`,
  phone: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M10.8 5.8h2.4"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"/></svg>`,
  order: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7.5h12l1 12a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5l1-12Z"/><path d="M9 7.5V6a3 3 0 0 1 6 0v1.5"/><path d="m9.5 14.2 2 2 3.5-3.6"/></svg>`,
  spinner: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity="0.28"/><path d="M21 12a9 9 0 0 0-9-9"/></svg>`,
  faceId: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 3.5H5.5a2 2 0 0 0-2 2v2M16.5 3.5h2a2 2 0 0 1 2 2v2M7.5 20.5H5.5a2 2 0 0 1-2-2v-2M16.5 20.5h2a2 2 0 0 0 2-2v-2"/><path d="M9 9.5v1.4M15 9.5v1.4M12 9.5v3.2c0 .6-.4 1-1 1"/><path d="M9 15.8c.9.9 1.9 1.3 3 1.3s2.1-.4 3-1.3"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M4 6.5h16"/><path d="M4 12h16"/><path d="M4 17.5h12"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5.5A2.5 2.5 0 0 1 3 18.5v-13A2.5 2.5 0 0 1 5.5 3H9"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>`,
  globe: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/></svg>`,
  wallet: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 9.5h19"/><path d="M15.5 14.2h3"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8.5a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  starOutline: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.6 12 17.5 6.2 20.6 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"/></svg>`,
  starFilled: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.6 12 17.5 6.2 20.6 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"/></svg>`,
};

const STORAGE_KEY = "gsmunlock247_v1";

const state = {
  services: [],
  groups: [],
  favoritesByUser: {},
  accountCacheByUser: {},
  source: "Live group catalog from www.gsmunlock247.com",
  serviceId: 0,
  catFilter: "all",
  masked: false,
  primaryDeviceId: "",
  fieldValues: {},
  lastSvcSyncAt: 0,
  resultMasked: true,
  showRawDrawer: false,
  history: [],
  liveOrders: [],
  notifications: [],
  readNotifIds: [],
  tab: "live",
  histSearch: "",
  inputMode: "single",
  bulkIdentifiersText: "",
  theme: "dark",
  lang: "en",
  privacy: true,
  slide: 0,
  stream: null,
  handoff: null,
  account: {
    serverBase: "https://www.gsmunlock247.com",
    token: "",
    user: null,
    avatarUrl: "",
    phpApiKey: "",
    dhruApiKey: "",
    pendingToken: "",
    authMode: "login",
    regPendingEmail: "",
    regDraft: null,
  },
  installPrompt: null,
  pollTimer: 0,
};

let particlePhone = null;
let toastTimer = 0;
let catalogBgSyncInFlight = false;
let depositGateways = [];
let selectedDepositGateway = "";
let activeDepositOrder = null;
let depositPollTimer = 0;
let depositStreamCtrl = null;
let depositStreamFailStreak = 0;
let depositLoadingGw = false;
let depositCreating = false;
let depositChecking = false;

function t(key, vars) {
  return I18n ? I18n.translate(state.lang, key, vars) : key;
}

function localizeMsg(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return "";
  return I18n && typeof I18n.localizeServerMessage === "function"
    ? I18n.localizeServerMessage(txt, state.lang)
    : txt;
}

function localizeDelivery(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return "";
  return I18n && typeof I18n.localizeDeliveryTime === "function"
    ? I18n.localizeDeliveryTime(txt, state.lang)
    : txt;
}

function localizeField(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return "";
  return I18n && typeof I18n.localizeFieldName === "function"
    ? I18n.localizeFieldName(txt, state.lang)
    : txt;
}

function localizeRole(raw) {
  const txt = String(raw || "").trim();
  return I18n && typeof I18n.localizeRole === "function"
    ? I18n.localizeRole(txt, state.lang)
    : txt || "User";
}

function localizeStatus(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return "";
  return I18n && typeof I18n.localizeStatus === "function"
    ? I18n.localizeStatus(txt, state.lang)
    : txt;
}

function analyzeLocalizedIdentifier(raw) {
  const res = analyzeIdentifier(raw);
  if (state.lang === "en") return res;
  const out = { ...res };
  if (res.kind === "empty") {
    out.formatHint = t("idHintDefault");
    out.error = t("idErrDefault");
  } else if (res.kind === "imei") {
    out.formatHint = res.valid
      ? t("idImeiValidHint", { tac: res.tac })
      : t("idImeiMismatchHint", { expected: res.expectedCheckDigit });
    out.error = res.valid ? "" : t("idImeiInvalidLuhn", { expected: res.expectedCheckDigit });
  } else if (res.kind === "partial_imei") {
    const len = res.normalized.length;
    out.formatHint = len < 15 ? t("idPartialUnder", { len }) : t("idPartialOver", { len });
    out.error = t("idErrDefault");
  } else if (res.kind === "serial") {
    const len = res.normalized.length;
    out.formatHint = len === 10 ? t("idSerial10") : len === 12 ? t("idSerial12") : len === 11 ? t("idSerial11") : t("idSerialOther", { len });
    out.error = "";
  } else {
    out.formatHint = t("idSerialShort");
    out.error = t("idErrDefault");
  }
  return out;
}

function effectivePhpKey() {
  const u = state.account.user || {};
  return String(state.account.phpApiKey || u.php_api_key || u.api_key || "").trim();
}

function effectiveDhruKey() {
  const u = state.account.user || {};
  return String(state.account.dhruApiKey || u.dhru_api_key || effectivePhpKey() || "").trim();
}

function serviceChannelLabel(svc) {
  if (!svc) return t("svcGroupCheck");
  if (svc.apiSource === "dhru" || svc.apiSource === "desktop-server") {
    return svc.serviceType === "REMOTE" ? t("svcRemoteDhru") : t("svcServerDhru");
  }
  return t("svcCheckPhp");
}

function isDarkTheme() {
  return document.documentElement.dataset.theme !== "light";
}

const BRAND_FALLBACK_SVG =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#161824" stroke="#2c3148" stroke-width="2"/><path d="M40 22v-3a8 8 0 0 0-8-8h-9a8 8 0 0 0-8 8v15a6 6 0 0 0 6 6h14l-7-6v4h-5a3 3 0 0 1-3-3V20a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v2h5z" fill="#ff6b1a"/><path d="M24 42v3a8 8 0 0 0 8 8h9a8 8 0 0 0 8-8v-4h-5v3a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-2l7-6-12 6z" fill="#ff3b1a"/><rect x="28" y="19" width="8" height="2.6" rx="1.3" fill="#22c5ff"/></svg>'
  );
if (typeof window !== "undefined") window.__brandFallbackSrc = BRAND_FALLBACK_SVG;
const BRAND_ONERROR = `onerror="this.onerror=null;if(window.__brandFallbackSrc)this.src=window.__brandFallbackSrc"`;

function circularBrandSrc() {
  return isDarkTheme() ? "./assets/logo-circle-dark.png" : "./assets/logo-circle-light.png";
}

function makeMark(size = 64) {
  return `<img class="mark-img" width="${size}" height="${size}" src="${circularBrandSrc()}" ${BRAND_ONERROR} alt="GsmUnlock247">`;
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function setIcon(id, svg) {
  const el = $(id);
  if (el) el.innerHTML = svg;
}

function formatUsdNumber(num) {
  const clean = Math.max(0, num);
  const fixed4 = clean.toFixed(4);
  const trimmed = fixed4.replace(/0+$/, "").replace(/\.$/, "");
  const parts = trimmed.split(".");
  if (!parts[1] || parts[1].length < 2) return "$" + clean.toFixed(2);
  return "$" + trimmed;
}

function formatPrice(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return t("costFree");
  return formatUsdNumber(num);
}

function formatCredit(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return "$0.00";
  return formatUsdNumber(num);
}

function userBalanceNum() {
  const u = state.account.user;
  if (!u) return 0;
  const raw = u.paid_balance !== undefined && u.paid_balance !== null ? u.paid_balance : u.balance;
  return Math.max(0, Number(raw || 0));
}

function userOverdueRemainNum() {
  const u = state.account.user;
  if (!u) return 0;
  const od = u.over_due_remaining !== undefined && u.over_due_remaining !== null ? u.over_due_remaining : u.overdue_remain;
  return Math.max(0, Number(od || 0));
}

function spendableBalanceNum() {
  const u = state.account.user;
  if (!u) return 0;
  if (u.account_balance !== undefined && u.account_balance !== null && Number.isFinite(Number(u.account_balance))) {
    return Math.max(0, Number(u.account_balance));
  }
  const unpaid = u.unpaid_spendable !== undefined && u.unpaid_spendable !== null ? Number(u.unpaid_spendable) : userOverdueRemainNum();
  return Math.max(0, userBalanceNum() + Math.max(0, unpaid || 0));
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    Object.assign(state, {
      serviceId: Number(raw.serviceId || 0),
      history: Array.isArray(raw.history) ? raw.history : [],
      theme: raw.theme || "dark",
      lang: I18n ? I18n.normalizeLang(raw.lang) : "en",
      privacy: raw.privacy !== false,
      services: Array.isArray(raw.services) ? raw.services : [],
      groups: Array.isArray(raw.groups) ? raw.groups : [],
      favoritesByUser: raw.favoritesByUser && typeof raw.favoritesByUser === "object" ? raw.favoritesByUser : {},
      accountCacheByUser: raw.accountCacheByUser && typeof raw.accountCacheByUser === "object" ? raw.accountCacheByUser : {},
      notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
      readNotifIds: Array.isArray(raw.readNotifIds) ? raw.readNotifIds.map(String) : [],
      account: {
        serverBase: ApiClient.normalizeBase(raw.account && raw.account.serverBase),
        token: (raw.account && raw.account.token) || "",
        user: (raw.account && raw.account.user) || null,
        avatarUrl: (raw.account && raw.account.avatarUrl) || "",
        phpApiKey: (raw.account && raw.account.phpApiKey) || "",
        dhruApiKey: (raw.account && raw.account.dhruApiKey) || "",
        pendingToken: "",
        authMode: "login",
        regPendingEmail: "",
        regDraft: null,
      },
    });
  } catch (e) {}
  applyTheme(state.theme);
  applyTranslations();
}

function save() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      serviceId: state.serviceId,
      history: state.history.slice(0, 80),
      theme: state.theme,
      lang: state.lang,
      privacy: state.privacy,
      services: state.services,
      groups: state.groups,
      favoritesByUser: state.favoritesByUser || {},
      accountCacheByUser: state.accountCacheByUser || {},
      notifications: (state.notifications || []).slice(0, 50),
      readNotifIds: (state.readNotifIds || []).slice(-200),
      account: {
        serverBase: state.account.serverBase,
        token: state.account.token,
        user: state.account.user,
        avatarUrl: state.account.avatarUrl || "",
        phpApiKey: state.account.phpApiKey || "",
        dhruApiKey: state.account.dhruApiKey || "",
      },
    })
  );
}

function applyTheme(mode) {
  state.theme = mode;
  const dark = mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const themeMeta = $("themeMeta");
  if (themeMeta) themeMeta.setAttribute("content", dark ? "#08080e" : "#f3f4f9");

  const themeSvg = dark ? ICONS.moon : ICONS.sun;
  setIcon("quickTheme", themeSvg);
  setIcon("authThemeBtn", themeSvg);
  setIcon("drawerThemeIco", themeSvg);
  if ($("drawerThemePill")) $("drawerThemePill").textContent = t(dark ? "themeDarkTitle" : "themeLightTitle");

  const src = circularBrandSrc();
  document.querySelectorAll(".mark img.mark-img, img.brand-logo-img").forEach((img) => {
    if (img.getAttribute("src") !== src) img.setAttribute("src", src);
  });
}

function setTxt(id, val) {
  const el = $(id);
  if (el) el.textContent = val;
}
function setAttr(id, attr, val) {
  const el = $(id);
  if (el) el.setAttribute(attr, val);
}
function setKicker(id, val) {
  const el = $(id);
  if (el) el.innerHTML = `<b>◆</b> ${escapeHtml(val)}`;
}

function currentFavUserKey() {
  const uname = state.account && state.account.user && state.account.user.username;
  return uname ? String(uname).trim().toLowerCase() : "_guest";
}

function getFavoriteIds() {
  const map = state.favoritesByUser || {};
  const list = map[currentFavUserKey()];
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))];
}

function isFavoriteService(id) {
  const num = Number(id);
  return num > 0 && getFavoriteIds().includes(num);
}

function toggleFavoriteService(id) {
  const num = Number(id);
  if (!Number.isFinite(num) || num <= 0) return false;
  if (!state.favoritesByUser || typeof state.favoritesByUser !== "object") {
    state.favoritesByUser = {};
  }
  const key = currentFavUserKey();
  const cur = getFavoriteIds();
  const idx = cur.indexOf(num);
  let added = false;
  if (idx >= 0) {
    cur.splice(idx, 1);
  } else {
    cur.unshift(num);
    added = true;
  }
  state.favoritesByUser[key] = cur.slice(0, 80);
  save();
  showToast(t(added ? "favSavedToast" : "favRemovedToast"));
  renderHomeFavorites();
  if ($("sheet") && $("sheet").classList.contains("on")) {
    renderCatalog();
  }
  return added;
}

function cacheAccountCatalogSnapshot() {
  const key = currentFavUserKey();
  if (!key || key === "_guest" || !Array.isArray(state.services) || !state.services.length) return;
  if (!state.accountCacheByUser || typeof state.accountCacheByUser !== "object") {
    state.accountCacheByUser = {};
  }
  state.accountCacheByUser[key] = {
    serviceId: Number(state.serviceId || 0),
    updatedAt: Date.now(),
    services: state.services.slice(0, 1200),
    groups: (state.groups || []).slice(0, 300),
  };
  // Keep at most 4 cached accounts to stay safely within localStorage quota
  const keys = Object.keys(state.accountCacheByUser);
  if (keys.length > 4) {
    keys
      .sort((a, b) => Number(state.accountCacheByUser[a]?.updatedAt || 0) - Number(state.accountCacheByUser[b]?.updatedAt || 0))
      .slice(0, keys.length - 4)
      .forEach((oldKey) => delete state.accountCacheByUser[oldKey]);
  }
}

function restoreAccountCatalogCache() {
  const key = currentFavUserKey();
  if (!key || key === "_guest") return false;
  const cached = state.accountCacheByUser && state.accountCacheByUser[key];
  if (!cached || !Array.isArray(cached.services) || !cached.services.length) return false;
  if (!state.services.length) {
    state.services = cached.services;
    state.groups = Array.isArray(cached.groups) ? cached.groups : [];
  }
  if (!state.serviceId || !state.services.some((s) => Number(s.id) === Number(state.serviceId))) {
    const favIds = getFavoriteIds();
    const prefFav = favIds.find((fid) => state.services.some((s) => Number(s.id) === Number(fid)));
    const cachedId = Number(cached.serviceId || 0);
    if (prefFav) {
      state.serviceId = prefFav;
    } else if (cachedId && state.services.some((s) => Number(s.id) === cachedId)) {
      state.serviceId = cachedId;
    } else if (state.services.length) {
      state.serviceId = Number(state.services[0].id);
    }
  }
  return true;
}

function renderHomeFavorites() {
  const strip = $("favStrip");
  if (!strip) return;
  const map = allServicesMap();
  const favServices = getFavoriteIds()
    .map((id) => map.get(Number(id)))
    .filter(Boolean);
  if (!favServices.length) {
    strip.hidden = true;
    strip.innerHTML = "";
    return;
  }
  strip.hidden = false;
  strip.innerHTML = favServices
    .map((s) => {
      const on = Number(s.id) === Number(state.serviceId);
      return `<button type="button" class="fav-chip${on ? " on" : ""}" data-fav-pick="${s.id}" title="${escapeHtml(s.name)}">
        <span class="fav-chip-star" aria-hidden="true">★</span>
        <span class="fav-chip-name">${escapeHtml(s.name)}</span>
        <span class="fav-chip-price">${formatPrice(s.price)}</span>
      </button>`;
    })
    .join("");
  strip.querySelectorAll("[data-fav-pick]").forEach((btn) => {
    btn.onclick = () => {
      state.serviceId = Number(btn.dataset.favPick);
      save();
      paintHome();
    };
  });
}

const SUPPORTED_LANGS = [
  ["en", "English", "EN"],
  ["vi", "Tiếng Việt", "VI"],
  ["th", "ภาษาไทย", "TH"],
];

function closeLangMenus() {
  [
    ["authLangBtn", "authLangMenu"],
    ["homeLangBtn", "homeLangMenu"],
    ["drawerLangBtn", "drawerLangMenu"],
  ].forEach(([btnId, menuId]) => {
    if ($(menuId)) $(menuId).hidden = true;
    if ($(btnId)) $(btnId).setAttribute("aria-expanded", "false");
  });
}

function toggleLangMenu(btnId, menuId) {
  const menu = $(menuId);
  const btn = $(btnId);
  if (!menu || !btn) return;
  const willOpen = menu.hidden;
  closeLangMenus();
  menu.hidden = !willOpen;
  btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
}

function renderLangMenuInto(menuEl, activeLang) {
  if (!menuEl || !I18n) return;
  menuEl.innerHTML = SUPPORTED_LANGS.map(([code, label, shortCode]) => {
    const on = code === activeLang;
    return `<button type="button" class="lang-menu-opt${on ? " on" : ""}" data-lang="${code}" role="menuitemradio" aria-checked="${on ? "true" : "false"}">
      ${I18n.flagBadge(code, 18)}
      <span>${escapeHtml(label)}</span>
      <span class="lang-code">${shortCode}</span>
    </button>`;
  }).join("");
  menuEl.querySelectorAll("[data-lang]").forEach((opt) => {
    opt.onclick = (e) => {
      e.stopPropagation();
      closeLangMenus();
      setLanguage(opt.dataset.lang);
    };
  });
}

function paintLanguageControls() {
  if (!I18n) return;
  const lang = I18n.normalizeLang(state.lang);
  document.documentElement.lang = lang;

  const topBtn = $("authLangBtn");
  if (topBtn) {
    topBtn.innerHTML = `${I18n.flagBadge(lang, 18)}<span>${escapeHtml(t("langShort"))}</span><span class="lang-chip-caret" aria-hidden="true">▾</span>`;
    topBtn.setAttribute("aria-label", t("switchLangAria"));
    topBtn.setAttribute("title", t("langName"));
  }
  const homeBtn = $("homeLangBtn");
  if (homeBtn) {
    homeBtn.innerHTML = I18n.flagBadge(lang, 20);
    homeBtn.setAttribute("aria-label", t("switchLangAria"));
    homeBtn.setAttribute("title", t("langName"));
  }
  const drawerBtn = $("drawerLangBtn");
  if (drawerBtn) {
    drawerBtn.innerHTML = `${I18n.flagBadge(lang, 17)}<span>${escapeHtml(t("langShort"))}</span><span class="lang-chip-caret" aria-hidden="true">▾</span>`;
    drawerBtn.setAttribute("aria-label", t("switchLangAria"));
    drawerBtn.setAttribute("title", t("langName"));
  }
  renderLangMenuInto($("authLangMenu"), lang);
  renderLangMenuInto($("homeLangMenu"), lang);
  renderLangMenuInto($("drawerLangMenu"), lang);
}

function applyTranslations() {
  paintLanguageControls();

  // Aria labels & titles
  setAttr("authMenuBtn", "aria-label", t("openMenuAria"));
  setAttr("homeMenuBtn", "aria-label", t("openMenuAria"));
  setAttr("slideMenuClose", "aria-label", t("closeMenuAria"));
  setAttr("authThemeBtn", "aria-label", t("appearanceAria"));
  setAttr("backHome", "aria-label", t("backAria"));
  setAttr("histBack", "aria-label", t("backAria"));
  setAttr("setBack", "aria-label", t("backAria"));
  setAttr("bannerClose", "aria-label", t("dismissAria"));
  setAttr("toggleAuthPass", "aria-label", t("showPassAria"));
  setAttr("toggleRegPass", "aria-label", t("showPassAria"));
  setAttr("walletStrip", "aria-label", t("walletAria"));
  setAttr("refreshWalletBtn", "aria-label", t("refreshWalletAria"));
  setAttr("refreshWalletBtn", "title", t("refreshWalletTitle"));
  setAttr("shareResultBtn", "aria-label", t("shareAria"));
  setAttr("shareResultBtn", "title", t("shareTitle"));
  setAttr("syncOrdersBtn", "aria-label", t("syncOrdersAria"));
  setAttr("syncOrdersBtn", "title", t("syncOrdersTitle"));
  setAttr("homeNotifBtn", "aria-label", t("notificationsAria"));
  setAttr("homeNotifBtn", "title", t("notificationsTitle"));
  setTxt("notifModalTitle", t("notificationsTitle"));
  setTxt("notifMarkAllBtn", t("notificationsMarkAllRead"));
  setTxt("notifEmptyTitle", t("notificationsEmptyTitle"));
  setTxt("notifEmptyDesc", t("notificationsEmptyDesc"));
  ["closeSheet", "accountClose", "depositClose", "notifModalClose", "deleteAccClose", "localToolClose", "legalClose", "installClose"].forEach((id) =>
    setAttr(id, "aria-label", t("closeAria"))
  );

  // Splash & Auth
  setKicker("splashKicker", t("splashKicker"));
  setTxt("authModeLoginBtn", t("authModeLogin"));
  setTxt("authModeRegBtn", t("authModeReg"));
  setTxt("authUserLabel", t("lblUsername"));
  setTxt("authPassLabel", t("lblPassword"));
  setTxt("authOtpLabel", t("lbl2fa"));
  setTxt("regUserLabel", t("lblUsername"));
  setTxt("regEmailLabel", t("lblEmail"));
  setTxt("regPassLabel", t("lblPassword"));
  setTxt("regOtpLabel", t("lblEmailOtp"));
  setAttr("authUser", "placeholder", t("phUsername"));
  setAttr("authPass", "placeholder", t("phPassword"));
  setAttr("authOtp", "placeholder", t("ph2faOtp"));
  setAttr("regUser", "placeholder", t("phUsername"));
  setAttr("regEmail", "placeholder", t("phEmail"));
  setAttr("regPass", "placeholder", t("phPassword"));
  setAttr("regOtp", "placeholder", t("phEmailOtp"));
  setTxt("regResendBtn", t("btnResend"));
  setTxt("regEditEmailBtn", t("btnEdit"));
  setTxt("authLocalToolBtn", t("authLinkTool"));
  setTxt("authPrivacyBtn", t("authLinkPrivacy"));
  setTxt("authTermsBtn", t("authLinkTerms"));
  setTxt("authInstallBtn", t("authLinkInstall"));

  // Onboard / Home / Checking
  setTxt("skipOnboard", t("btnDone"));
  setTxt("openHistoryLabel", t("lblOrders"));
  setTxt("quickPasteLabel", t("lblParse"));
  setTxt("depositBtnLabel", t("lblAddFunds"));
  if ($("camBtn")) $("camBtn").innerHTML = `${ICONS.camera}<span>${escapeHtml(t("btnCamera"))}</span>`;
  if ($("photoBtn")) $("photoBtn").innerHTML = `${ICONS.photo}<span>${escapeHtml(t("btnPhoto"))}</span>`;
  setKicker("checkingKicker", t("checkingKicker"));
  setTxt("stepValidateLabel", t("stepValidate"));
  setTxt("stepProcessLabel", t("stepProcess"));
  setTxt("stepReportLabel", t("stepReport"));

  // Result / Handoff / History / Settings
  setTxt("pasteClipBtn", t("btnPasteClip"));
  setTxt("sampleStripLabel", t("lblSamples"));
  setAttr("pasteBox", "placeholder", t("phPasteReport"));
  setTxt("saveReport", t("btnParseSave"));

  setTxt("histTitle", t("histTitle"));
  setTxt("tabLiveOrders", t("tabLiveOrders"));
  setTxt("tabLocalSaved", t("tabSavedCards"));
  setAttr("histSearch", "placeholder", t("phHistSearch"));

  setTxt("setTitle", t("setTitle"));
  setTxt("setGroupAccount", t("setGroupAccount"));
  setTxt("setGroupLang", t("setGroupLang"));
  setTxt("setGroupAppear", t("setGroupAppear"));
  setTxt("setGroupLegal", t("setGroupLegal"));
  setTxt("setGroupData", t("setGroupData"));
  setTxt("faceIdSetTitle", t("setFaceIdTitle"));
  setTxt("privacySetTitle", t("setPrivLockTitle"));
  setTxt("privacySetSub", t("setPrivLockSub"));
  setTxt("settingsPrivacyTitle", t("setPrivPolicyTitle"));
  setTxt("settingsPrivacySub", t("setPrivPolicySub"));
  setTxt("settingsTermsTitle", t("setTermsTitle"));
  setTxt("settingsTermsSub", t("setTermsSub"));
  setTxt("installCardTitle", t("setInstantAppTitle"));
  setTxt("clearHistTitle", t("setClearTitle"));
  setTxt("exportHistTitle", t("setExportTitle"));
  setTxt("exportHistSub", t("setExportSub"));

  // Sheet & Modals
  setKicker("sheetKicker", t("sheetKicker"));
  setTxt("sheetTitle", t("sheetTitle"));
  setAttr("filter", "placeholder", t("phFilterServices"));

  setKicker("accModalKicker", t("accModalKicker"));
  setTxt("accountModalTitle", t("accModalTitle"));
  setTxt("accLblUser", t("accLblUsername"));
  setTxt("accLblTier", t("accLblTier"));
  setTxt("accLblCredit", t("accLblCredit"));
  setTxt("accLblServices", t("accLblServices"));
  setTxt("accApiSummary", t("accApiSummary"));
  setTxt("accLblPhpKey", t("accLblPhpKey"));
  setAttr("accPhpKeyInput", "placeholder", t("accPhPhpKey"));
  setAttr("accPhpChangeBtn", "aria-label", t("accChangeKeyAria"));
  setAttr("accPhpChangeBtn", "title", t("accChangeKeyTitle"));
  setTxt("accLblDhruKey", t("accLblDhruKey"));
  setAttr("accDhruKeyInput", "placeholder", t("accPhDhruKey"));
  setAttr("accDhruChangeBtn", "aria-label", t("accChangeKeyAria"));
  setAttr("accDhruChangeBtn", "title", t("accChangeKeyTitle"));
  setTxt("accCancelKeysBtn", t("btnCancel"));
  setTxt("accSaveKeysBtn", t("btnSaveKeysSync"));
  setTxt("accountRefreshBtn", t("btnSyncPricesCredit"));
  setTxt("accountLogoutBtn", t("menuSignOut"));
  setTxt("accountDeleteBtn", t("btnDeleteAccount"));

  setKicker("depKicker", t("depKicker"));
  setTxt("depModalTitle", t("depTitle"));
  setTxt("depSelectMethodLbl", t("depSelectMethod"));
  setTxt("depAmountLbl", t("depAmountLabel"));
  setAttr("depositAmountInput", "placeholder", t("depAmountPlaceholder"));
  setTxt("depositCreateBtn", depositCreating ? t("depCreating") : t("depBtnCreate"));
  setTxt("depositCheckBtn", depositChecking ? t("depChecking") : t("depBtnCheck"));
  setTxt("depositNewBtn", t("depBtnNew"));
  if ($("depositModal") && $("depositModal").classList.contains("on")) {
    renderDepositGateways();
    if (activeDepositOrder) renderDepositOrderView();
  }

  setKicker("delModalKicker", t("delModalKicker"));
  setTxt("delModalTitle", t("delModalTitle"));
  const delUser = (state.account.user && state.account.user.username) || "account";
  setTxt("delModalDesc", t("delModalDesc", { user: delUser }));
  setTxt("delPassLabel", t("delPassLabel"));
  setAttr("deleteConfirmPass", "placeholder", t("delPassPh"));
  setTxt("confirmDeleteAccountBtn", t("btnReqServerDelete"));
  setTxt("confirmEraseOnlyBtn", t("btnEraseLocal"));
  setTxt("cancelDeleteBtn", t("btnCancel"));

  setKicker("localKicker", t("localKicker"));
  setTxt("localTitle", t("localTitle"));
  setTxt("localDesc", t("localDesc"));
  setAttr("localToolInput", "placeholder", t("localPh"));
  setTxt("localToolDoneBtn", t("btnClose"));
  setTxt("legalOkBtn", t("btnClose"));

  setKicker("installKicker", t("installKicker"));
  setTxt("installSubBadge", t("installSubBadge"));
  setTxt("installNowBtn", t("btnInstallNow"));
  setTxt("installProfileLink", t("installIosProfileBtn"));
  setTxt("installOkBtn", t("btnGotIt"));

  setTxt("infoTitle", t("infoTitle"));
  setTxt("infoDesc", t("infoDesc"));
  setTxt("infoClose", t("btnOk"));

  setTxt("scanTip", t("scanTipDefault"));
  setTxt("captureScanBtn", t("btnCaptureOcr"));
  setTxt("closeScan", t("btnCloseCamera"));
  setTxt("privacyVeilCopy", t("privacyVeilCopy"));

  // Slide Drawer Labels
  setTxt("drawerNavLabel", t("menuNavLabel"));
  setTxt("drawerToolsLabel", t("menuToolsLabel"));
  setTxt("drawerHomeTitle", t("menuPlaceOrder"));
  setTxt("drawerHomeSub", t("menuPlaceOrderNavSub"));
  setTxt("drawerSvcTitle", t("menuServices"));
  setTxt("drawerSvcSub", t("menuServicesSub"));
  setTxt("drawerOrdersTitle", t("menuOrders"));
  setTxt("drawerOrdersSub", t("menuOrdersSub"));
  setTxt("drawerSyncTitle", t("menuSync"));
  setTxt("drawerSyncSub", t("menuSyncSub"));
  setTxt("drawerSettingsTitle", t("menuSettings"));
  setTxt("drawerSettingsSub", t("menuSettingsSub"));
  setTxt("drawerLangTitle", t("menuLangTitle"));
  setTxt("drawerLangSub", t("menuLangSub"));
  setTxt("drawerThemeTitle", t("menuAppearTitle"));
  setTxt("drawerThemeSub", t("menuAppearSub"));
  setTxt("drawerUtilityTitle", t("menuPlaceOrder"));
  setTxt("drawerUtilitySub", t("menuPlaceOrderToolSub"));
  setTxt("drawerGuideTitle", t("menuGuideTitle"));
  setTxt("drawerGuideSub", t("menuGuideSub"));
  setTxt("drawerInstallTitle", t("menuInstantAppTitle"));
  setTxt("drawerInstallSub", t("menuInstantAppSub"));
  setTxt("drawerPrivacyTitle", t("menuPrivacyTitle"));
  setTxt("drawerPrivacySub", t("menuPrivacySub"));
  setTxt("drawerTermsTitle", t("menuTermsTitle"));
  setTxt("drawerTermsSub", t("menuTermsSub"));
  setTxt("drawerLogoutLabel", t("menuSignOut"));

  const dark = isDarkTheme();
  setTxt("drawerThemePill", t(dark ? "themeDarkTitle" : "themeLightTitle"));

  if ($("svcInputsWrap")) $("svcInputsWrap").dataset.sig = "";
  paintSlideMenu();
  if ($("auth")) paintAuth();
  if ($("home")) paintHome();
  if ($("history")) paintHistory();
  if ($("settings")) paintSettings();
  setTxt("authForgotLink", t("authForgotPassword"));
  setTxt("regPortalTitle", t("regPortalTitle"));
  setTxt("regPortalDesc", t("regPortalDesc"));
  if ($("accountModal") && $("accountModal").classList.contains("on")) paintAccountModalFields(true);
  if ($("onboard") && $("onboard").classList.contains("on")) paintSlide();
  if ($("sheet") && $("sheet").classList.contains("on")) renderCatalog();
  if ($("handoff") && $("handoff").classList.contains("on") && state.handoff) showHandoff(state.handoff);
  if ($("localToolModal") && $("localToolModal").classList.contains("on")) renderLocalTool($("localToolInput").value);
  if ($("legalModal") && $("legalModal").classList.contains("on")) openLegalModal($("legalModal").dataset.kind || "privacy");
  if ($("installModal") && $("installModal").classList.contains("on")) openInstallModal();
}

function setLanguage(lang, opts = {}) {
  const next = I18n ? I18n.normalizeLang(lang) : "en";
  state.lang = next;
  save();
  applyTranslations();
  if (!opts.silent) showToast(t("switchedLangToast"));
}

let avatarSyncInFlight = "";
let avatarSyncedKey = "";

function effectiveUserAvatarUrl() {
  const u = state.account.user;
  if (!u || !state.account.token) return "";
  const direct = u.avatar_url || u.avatar || u.photos || state.account.avatarUrl || "";
  if (direct && typeof ApiClient.resolveAvatarUrl === "function") {
    const resolved = ApiClient.resolveAvatarUrl(state.account.serverBase, direct);
    if (resolved) return resolved;
  }
  if (typeof ApiClient.buildFallbackAvatarUrl === "function") {
    return ApiClient.buildFallbackAvatarUrl(state.account.serverBase, {
      email: u.email || "",
      username: u.username || "",
      name: u.name || u.display_name || u.username || "",
    });
  }
  return "";
}

function renderAvatarSlot(el, url, fallbackText, altText) {
  if (!el) return;
  const fallback = String(fallbackText || "U").trim() || "U";
  const nextUrl = String(url || "").trim();
  const existingImg = el.querySelector("img.avatar-img");
  if (!nextUrl) {
    if (existingImg) existingImg.remove();
    delete el.dataset.avatarSrc;
    delete el.dataset.avatarFailed;
    el.classList.remove("has-photo");
    el.textContent = fallback;
    return;
  }
  if (el.dataset.avatarSrc === nextUrl && existingImg) {
    el.classList.add("has-photo");
    return;
  }
  if (el.dataset.avatarSrc === nextUrl && el.dataset.avatarFailed === nextUrl) {
    el.classList.remove("has-photo");
    el.textContent = fallback;
    return;
  }
  delete el.dataset.avatarFailed;
  el.textContent = fallback;
  el.dataset.avatarSrc = nextUrl;
  el.classList.add("has-photo");
  const img = document.createElement("img");
  img.className = "avatar-img";
  img.alt = altText || "";
  img.loading = "lazy";
  img.decoding = "async";
  img.referrerPolicy = "no-referrer";
  img.onload = () => {
    delete el.dataset.avatarFailed;
    el.classList.add("has-photo");
  };
  img.onerror = () => {
    if (img.parentNode === el) img.remove();
    el.classList.remove("has-photo");
    el.dataset.avatarFailed = nextUrl;
  };
  img.src = nextUrl;
  el.appendChild(img);
}

function paintAllUserAvatars() {
  const authed = Boolean(state.account.token && state.account.user);
  const u = state.account.user;
  const uname = (u && u.username) || "account";
  const short1 = uname.slice(0, 1).toUpperCase() || "U";
  const short2 = uname.slice(0, 2).toUpperCase() || "iU";
  const url = authed ? effectiveUserAvatarUrl() : "";

  renderAvatarSlot($("homeUserAvatar"), url, short1, uname);
  renderAvatarSlot($("drawerAvatar"), authed ? url : "", authed ? short2 : "G2", authed ? uname : "GsmUnlock247");
  renderAvatarSlot($("accIco"), authed ? url : "", authed ? short1 : "?", authed ? uname : "");
  renderAvatarSlot($("accModalAvatar"), url, short2, uname);
  if ($("accModalSub")) {
    const email = u && u.email ? ` · ${u.email}` : (u && u.role ? ` · ${u.role}` : "");
    $("accModalSub").textContent = authed ? `@${uname}${email}` : "@account";
  }
}

async function syncUserAvatar(force = false) {
  const u = state.account.user;
  if (!state.account.token || !u || typeof ApiClient.avatar !== "function") return "";
  const ident = String(u.username || u.email || "").trim();
  if (!ident) return "";
  const cacheKey = `${state.account.serverBase}|${ident}|${u.email || ""}`;
  if (!force && state.account.avatarUrl && avatarSyncedKey === cacheKey) {
    return state.account.avatarUrl;
  }
  if (avatarSyncInFlight === cacheKey && !force) {
    return state.account.avatarUrl || "";
  }
  avatarSyncInFlight = cacheKey;
  try {
    const resp = await ApiClient.avatar(state.account.serverBase, {
      token: state.account.token,
      identifier: ident,
      email: u.email || "",
      username: u.username || "",
      name: u.name || u.display_name || u.username || "",
    });
    const data = resp && resp.data;
    const fetched = data && data.avatar_url ? String(data.avatar_url).trim() : "";
    if (fetched) {
      avatarSyncedKey = cacheKey;
      if (state.account.avatarUrl !== fetched) {
        state.account.avatarUrl = fetched;
        save();
        paintAllUserAvatars();
      }
      return fetched;
    }
  } catch (e) {
  } finally {
    if (avatarSyncInFlight === cacheKey) avatarSyncInFlight = "";
  }
  return state.account.avatarUrl || "";
}

function paintSlideMenu() {
  const authed = Boolean(state.account.token && state.account.user);
  const u = state.account.user || {};
  const uname = String(u.username || "account").trim();
  const role = localizeRole(String(u.role || "User").trim());
  const svcCount = state.services.length;
  const ordCount = state.liveOrders.length || state.history.length;

  paintLanguageControls();
  if ($("drawerSubTitle")) {
    $("drawerSubTitle").textContent = authed ? t("menuSubAuth", { role }) : t("menuSubGuest");
  }
  paintAllUserAvatars();
  if ($("drawerAccName")) {
    $("drawerAccName").textContent = authed ? `@${uname}` : t("menuSignInTitle");
  }
  if ($("drawerAccSub")) {
    $("drawerAccSub").textContent = authed ? t("menuAccSub", { count: svcCount }) : t("menuSignInSub");
  }
  if ($("drawerAccBal")) {
    $("drawerAccBal").hidden = !authed;
    if (authed) $("drawerAccBal").textContent = formatCredit(userBalanceNum());
  }
  if ($("drawerAuthedGroup")) $("drawerAuthedGroup").hidden = !authed;
  if ($("drawerUtilityBtn")) $("drawerUtilityBtn").hidden = authed;
  if ($("drawerInstallBtn")) $("drawerInstallBtn").hidden = isNativeAppRuntime();
  if ($("drawerLogoutBtn")) $("drawerLogoutBtn").hidden = !authed;
  if ($("drawerSvcCount")) $("drawerSvcCount").textContent = String(svcCount);
  if ($("drawerOrdersCount")) {
    $("drawerOrdersCount").hidden = ordCount <= 0;
    $("drawerOrdersCount").textContent = String(ordCount);
  }
  if ($("drawerThemePill")) {
    $("drawerThemePill").textContent = t(isDarkTheme() ? "themeDarkTitle" : "themeLightTitle");
  }
}

function openSlideMenu() {
  paintSlideMenu();
  const menu = $("slideMenu");
  const bg = $("slideMenuBg");
  if (!menu || !bg) return;
  bg.classList.add("on");
  menu.classList.add("on");
  bg.setAttribute("aria-hidden", "false");
  menu.setAttribute("aria-hidden", "false");
}

function closeSlideMenu() {
  const menu = $("slideMenu");
  const bg = $("slideMenuBg");
  if (!menu || !bg) return;
  bg.classList.remove("on");
  menu.classList.remove("on");
  bg.setAttribute("aria-hidden", "true");
  menu.setAttribute("aria-hidden", "true");
}

function show(id) {
  closeSlideMenu();
  if (id !== "handoff" && state.pollTimer) {
    clearTimeout(state.pollTimer);
    state.pollTimer = 0;
  }
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === id));
  if (particlePhone) {
    if (id === "checking") particlePhone.start();
    else particlePhone.stop();
  }
  if (id === "auth") paintAuth();
  if (id === "home") {
    paintHome();
    if (state.account.token && !catalogBgSyncInFlight && (state.services.length === 0 || Date.now() - state.lastSvcSyncAt > 4000)) {
      catalogBgSyncInFlight = true;
      syncUserProfileAndServices()
        .then((ok) => {
          if (ok && $("home").classList.contains("on")) paintHome();
          if ($("sheet").classList.contains("on")) renderCatalog();
        })
        .catch(() => null)
        .finally(() => {
          catalogBgSyncInFlight = false;
        });
    }
  }
  if (id === "history") {
    paintHistory();
    syncOrders(true);
  }
  if (id === "settings") paintSettings();
}

function showToast(msg) {
  const tEl = $("toast");
  tEl.textContent = localizeMsg(msg);
  tEl.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => tEl.classList.remove("on"), 2600);
}

let bannerActionHandler = null;
function setBanner(text, opts = {}) {
  const banner = $("banner");
  const txtEl = $("bannerText");
  const actBtn = $("bannerAct");
  const msg = localizeMsg(text);
  txtEl.textContent = msg;
  banner.classList.remove("ok", "on");
  bannerActionHandler = null;
  if (actBtn) actBtn.hidden = true;
  if (!msg) return;
  if (opts.kind === "ok") banner.classList.add("ok");
  if (actBtn && typeof opts.onAction === "function") {
    actBtn.textContent = opts.actionLabel || t("orderViewResult");
    actBtn.hidden = false;
    bannerActionHandler = opts.onAction;
  }
  banner.classList.add("on");
}

function playReadyChime() {
  try {
    if (navigator.vibrate) navigator.vibrate([24, 36, 48]);
  } catch (e) {}
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.24);
    });
    setTimeout(() => ctx.close().catch(() => null), 600);
  } catch (e) {}
}

function requestOrderNotificationPermissionOnce() {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "default") {
    Notification.requestPermission().catch(() => null);
  }
}

function notifyCompletedOrder(h) {
  if (!h) return;
  const tag = h.orderId ? `#${h.orderId}` : "";
  const isRej = /reject|cancel|refund|fail/i.test(String(h.orderStatus || ""));
  const titleText = isRej
    ? `${tag ? tag + " " : ""}${h.orderStatus}`
    : h.orderId
      ? t("orderReadyTitle", { id: h.orderId })
      : t("orderGenericReady");
  const summary = `${titleText} · ${h.service || t("svcGroupCheck")}${h.identifier ? ` (${maskTail(h.identifier)})` : ""}`;

  playReadyChime();
  showToast(titleText);

  setBanner(summary, {
    kind: isRej ? "warn" : "ok",
    actionLabel: t("orderViewResult"),
    onAction: () => {
      setBanner("");
      showHandoff(h);
    },
  });

  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    try {
      const n = new Notification(`GsmUnlock247 · ${titleText}`, {
        body: `${h.service || t("svcGroupCheck")} (${h.identifier || ""})`,
        icon: "./assets/icon-circle-192.png",
        tag: `gsm247-order-${h.orderId || h.id}`,
      });
      n.onclick = () => {
        try {
          window.focus();
        } catch (e) {}
        n.close();
        showHandoff(h);
      };
    } catch (e) {}
  }
}

function toneFor(name) {
  const n = String(name || "").toLowerCase();
  if (/mdm|fmi|icloud|activation/.test(n)) return "violet";
  if (/carrier|sim|blacklist|gsx|knox/.test(n)) return "amber";
  if (/warranty|ultimate|all-in|pro/.test(n)) return "green";
  if (/xiaomi|android|pixel|huawei|oppo|honor|motorola|oneplus|zte/.test(n)) return "pink";
  return "blue";
}

function capabilitiesFor(item) {
  if (item.caps) return item.caps;
  const n = String(item.name || "").toLowerCase();
  const caps = [];
  if (/all-in|ultimate|gsx|info|model|description/.test(n)) caps.push("Model & Specs");
  if (/fmi|icloud|activation/.test(n)) caps.push("Activation Lock");
  if (/mdm/.test(n)) caps.push("MDM Supervision");
  if (/carrier|sim/.test(n)) caps.push("Carrier & SIM-Lock");
  if (/blacklist|lost|clean/.test(n)) caps.push("Clean / Lost Status");
  if (/warranty|coverage|purchase/.test(n)) caps.push("Warranty & Coverage");
  if (/knox/.test(n)) caps.push("Knox Guard");
  if (!caps.length) caps.push(item.group || "Live Check");
  return caps.slice(0, 3);
}

function allServicesMap() {
  const map = new Map();
  state.services.forEach((item) => {
    if (!item || !item.id) return;
    const price = Number(item.price ?? 0);
    const caps = capabilitiesFor(item);
    const delivery = localizeDelivery(item.delivery) || t("svcDeliveryInstant");
    map.set(Number(item.id), {
      ...item,
      id: Number(item.id),
      price,
      free: price <= 0,
      tone: toneFor(item.name),
      caps,
      delivery,
      blurb: `${item.group || t("svcGroupCheck")} · ${delivery}`,
    });
  });
  return map;
}

function currentService() {
  const map = allServicesMap();
  if (state.serviceId && map.has(Number(state.serviceId))) {
    return map.get(Number(state.serviceId));
  }
  const first = map.values().next().value;
  if (first) {
    state.serviceId = first.id;
    return first;
  }
  return {
    id: 0,
    name: t("noServicesTitle"),
    price: 0,
    free: true,
    tone: "blue",
    group: t("svcGroupCheck"),
    delivery: t("svcDeliveryInstant"),
    blurb: t("noServicesBlurb"),
    caps: [],
    inputs: [],
    isRent: false,
  };
}

function isPrimaryDeviceInputName(name) {
  const clean = String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  return /^(imei|sn|serial|serial number|imei number|imei\s*1|imei1|imei\s*\/\s*sn|sn\s*\/\s*imei|imei\s*\/\s*serial|serial\s*\/\s*imei|imei\s+or\s+serial)$/.test(
    clean
  );
}

function isDeviceField(inp) {
  const clean = String((inp && (inp.name || inp.key)) || "").trim().toLowerCase();
  return isPrimaryDeviceInputName(clean) || /\b(imei|serial|sn|ecid|udid)\b/.test(clean);
}

function isImeiStrictField(inp) {
  const clean = String((inp && (inp.name || inp.key)) || "").trim().toLowerCase();
  return /^(imei|imei\s*number|imei\s*1|imei1)$/.test(clean);
}

function resolveServiceFields(svc) {
  if (svc && svc.isRent && (!Array.isArray(svc.inputs) || !svc.inputs.length)) {
    return [];
  }
  const raw = Array.isArray(svc && svc.inputs)
    ? svc.inputs.filter((inp) => inp && (inp.name || inp.key) && String(inp.name || inp.key).trim())
    : [];
  if (!raw.length) {
    return [
      {
        name: "IMEI / Serial",
        label: t("fieldImeiSerial"),
        type: "text",
        placeholder: t("phEnterImeiSerial"),
        options: [],
        required: true,
        deviceField: true,
        imeiOnly: false,
        primaryDevice: true,
        storageKey: "__primary_device__",
      },
    ];
  }
  const seen = new Set();
  const out = [];
  raw.forEach((inp, idx) => {
    const name = String(inp.name || inp.key || `Field ${idx + 1}`).trim();
    const dedupKey = name.toLowerCase();
    if (!name || seen.has(dedupKey)) return;
    seen.add(dedupKey);
    const options = Array.isArray(inp.options) ? inp.options.map((o) => String(o).trim()).filter(Boolean) : [];
    const lowerType = String(inp.type || "text").trim().toLowerCase();
    const isSelect = options.length > 0 || lowerType === "select";
    const htmlType = isSelect
      ? "select"
      : lowerType === "password" || /password/i.test(name)
        ? "password"
        : lowerType === "email" || /email/i.test(name)
          ? "email"
          : lowerType === "number" || /^qnt$/i.test(name)
            ? "number"
            : "text";
    const primaryDevice = isPrimaryDeviceInputName(name);
    const deviceField = isDeviceField(inp);
    const imeiOnly = isImeiStrictField(inp);
    const displayName = localizeField(name);
    const defaultPh = imeiOnly
      ? t("phEnterImei")
      : primaryDevice
        ? /^sn|serial/i.test(name) && !/imei/i.test(name)
          ? t("phEnterField", { name: displayName })
          : t("phEnterImeiSerial")
        : t("phEnterField", { name: displayName });
    out.push({
      name,
      label: /^qnt$/i.test(name) ? t("qntLabel") : displayName,
      type: htmlType,
      placeholder: String(inp.placeholder || defaultPh),
      options,
      min: inp.min !== undefined ? Number(inp.min) : htmlType === "number" ? 1 : undefined,
      max: inp.max !== undefined ? Number(inp.max) : undefined,
      defaultValue: inp.defaultValue !== undefined ? String(inp.defaultValue) : "",
      required: inp.required !== false,
      deviceField,
      imeiOnly,
      primaryDevice,
      storageKey: primaryDevice ? "__primary_device__" : dedupKey,
    });
  });
  return out;
}

function inputSignature(svc, fields) {
  const svcId = (svc && svc.id) || 0;
  const rentFlag = svc && svc.isRent ? "R" : "D";
  return `${state.lang}::${svcId}::${rentFlag}::${fields.map((f) => `${f.name}|${f.type}|${f.options.join(",")}`).join(";")}`;
}

function rawId() {
  const wrap = $("svcInputsWrap");
  const devInput = wrap && wrap.querySelector('[data-primary-device="1"], [data-device-field="1"]');
  if (devInput) {
    const val = state.masked && devInput.dataset.primaryDevice === "1" ? devInput.dataset.raw || "" : devInput.value || "";
    return val.replace(/\s+/g, "").toUpperCase();
  }
  return String(state.primaryDeviceId || "").replace(/\s+/g, "").toUpperCase();
}

function setPrimaryDeviceValue(val) {
  const clean = String(val || "").replace(/\s+/g, "").toUpperCase();
  state.primaryDeviceId = clean;
  state.fieldValues.__primary_device__ = clean;
  state.masked = false;
  const wrap = $("svcInputsWrap");
  const devInput = wrap && wrap.querySelector('[data-primary-device="1"], [data-device-field="1"]');
  if (devInput) {
    devInput.value = clean;
    devInput.dataset.raw = clean;
    if (devInput.dataset.storageKey) state.fieldValues[devInput.dataset.storageKey] = clean;
  }
}

function renderServiceInputs(svc) {
  const wrap = $("svcInputsWrap");
  if (!wrap) return;
  const fields = resolveServiceFields(svc);
  const sig = inputSignature(svc, fields);
  if (wrap.dataset.sig === sig) {
    const devInput = wrap.querySelector('[data-primary-device="1"]');
    const maskBtn = wrap.querySelector("[data-mask-btn]");
    if (maskBtn) {
      maskBtn.innerHTML = state.masked ? ICONS.eyeOff : ICONS.eye;
      maskBtn.setAttribute("aria-pressed", state.masked ? "true" : "false");
    }
    if (devInput && state.masked && !devInput.dataset.raw && state.primaryDeviceId) {
      devInput.dataset.raw = state.primaryDeviceId;
    }
    return;
  }
  wrap.dataset.sig = sig;

  if (!fields.length) {
    wrap.innerHTML = `<div class="rent-ready-pill"><i class="ready-dot"></i> ${escapeHtml(t("rentNoInputReady"))}</div>`;
    return;
  }

  const showFieldLabel = fields.length > 1;
  let primaryBadgeAssigned = false;
  wrap.innerHTML = fields
    .map((f) => {
      const isPrimaryBox = f.primaryDevice || (!primaryBadgeAssigned && f.deviceField);
      if (isPrimaryBox) primaryBadgeAssigned = true;
      const savedVal =
        f.primaryDevice || isPrimaryBox
          ? state.fieldValues[f.storageKey] ?? state.primaryDeviceId ?? ""
          : state.fieldValues[f.storageKey] ?? f.defaultValue ?? "";
      const fieldLabelHtml = showFieldLabel ? `<label class="svc-field-label">${escapeHtml(f.label)}</label>` : "";

      if (f.type === "select") {
        const opts = f.options
          .map((o) => `<option value="${escapeHtml(o)}"${savedVal === o ? " selected" : ""}>${escapeHtml(o)}</option>`)
          .join("");
        return `<div class="svc-field-group">
          ${fieldLabelHtml}
          <div class="field">
            <select aria-label="${escapeHtml(f.label)}" data-field-name="${escapeHtml(f.name)}" data-storage-key="${escapeHtml(f.storageKey)}">
              <option value="">${escapeHtml(t("selectOptionPh", { label: f.label }))}</option>
              ${opts}
            </select>
          </div>
        </div>`;
      }

      const shownVal = isPrimaryBox && state.masked && savedVal ? maskMiddle(savedVal) : savedVal;
      const actionsHtml = isPrimaryBox
        ? `<button type="button" data-mask-btn="1" aria-label="${escapeHtml(t("toggleMaskAria"))}" aria-pressed="${state.masked ? "true" : "false"}">${state.masked ? ICONS.eyeOff : ICONS.eye}</button><button type="button" data-clear-btn="1" aria-label="${escapeHtml(t("clearAria"))}">${ICONS.clear}</button>`
        : "";
      const minAttr = f.type === "number" && f.min !== undefined ? ` min="${f.min}"` : "";
      const maxAttr = f.type === "number" && f.max !== undefined ? ` max="${f.max}"` : "";

      return `<div class="svc-field-group">
        ${fieldLabelHtml}
        <div class="field">
          <input type="${escapeHtml(f.type)}" aria-label="${escapeHtml(f.label)}" data-field-name="${escapeHtml(f.name)}" data-storage-key="${escapeHtml(f.storageKey)}" data-device-field="${f.deviceField ? "1" : "0"}" data-primary-device="${isPrimaryBox ? "1" : "0"}" data-raw="${escapeHtml(savedVal)}" value="${escapeHtml(shownVal)}" placeholder="${escapeHtml(f.placeholder)}" autocomplete="off" spellcheck="false" maxlength="${f.deviceField ? "40" : "120"}"${minAttr}${maxAttr}>
          ${actionsHtml}
        </div>
      </div>`;
    })
    .join("");

  wrap.querySelectorAll("input, select").forEach((el) => {
    const isPrim = el.dataset.primaryDevice === "1";
    const isDev = el.dataset.deviceField === "1";
    const key = el.dataset.storageKey;

    el.addEventListener("focus", () => {
      if (!isPrim || !state.masked) return;
      state.masked = false;
      el.value = el.dataset.raw || state.primaryDeviceId || "";
    });

    el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
      if (isPrim && state.masked) return;
      const raw = isDev ? el.value.replace(/\s+/g, "").toUpperCase() : el.value;
      if (isPrim) {
        state.primaryDeviceId = raw;
        el.dataset.raw = raw;
      }
      if (key) state.fieldValues[key] = raw;
      paintHome();
    });

    if (el.tagName === "INPUT") {
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") runCheck();
      });
    }
  });

  const maskBtn = wrap.querySelector("[data-mask-btn]");
  if (maskBtn) {
    maskBtn.onclick = () => {
      const devInput = wrap.querySelector('[data-primary-device="1"]');
      if (!devInput) return;
      const raw = rawId();
      devInput.dataset.raw = raw;
      state.primaryDeviceId = raw;
      state.masked = !state.masked;
      devInput.value = state.masked && raw ? maskMiddle(raw) : raw;
      paintHome();
    };
  }

  const clearBtn = wrap.querySelector("[data-clear-btn]");
  if (clearBtn) {
    clearBtn.onclick = () => {
      const devInput = wrap.querySelector('[data-primary-device="1"]');
      setPrimaryDeviceValue("");
      if (devInput) devInput.focus();
      setBanner("");
      paintHome();
    };
  }
}

function collectServiceInputs(svc) {
  const fields = resolveServiceFields(svc);
  const wrap = $("svcInputsWrap");
  const valuesMap = {};
  const customInputs = {};
  let primaryIdentifier = "";
  let firstNonPassValue = "";
  let firstError = "";
  let allFilled = true;
  let hasDeviceField = false;
  let qnt = 0;

  fields.forEach((f, idx) => {
    if (f.deviceField) hasDeviceField = true;
    const domEl = wrap && Array.from(wrap.querySelectorAll("[data-field-name]")).find((el) => el.dataset.fieldName === f.name);
    let val = domEl
      ? domEl.dataset.primaryDevice === "1" && state.masked
        ? domEl.dataset.raw || ""
        : domEl.value || ""
      : state.fieldValues[f.storageKey] ?? f.defaultValue ?? "";

    val = f.deviceField ? String(val).replace(/\s+/g, "").toUpperCase() : String(val).trim();
    valuesMap[f.name] = val;

    if (!val && f.required) {
      allFilled = false;
      if (!firstError) firstError = t("errEnterField", { label: f.label });
    } else if (val) {
      if (f.imeiOnly) {
        const res = analyzeLocalizedIdentifier(val);
        if (!res.valid || res.kind !== "imei") {
          allFilled = false;
          if (!firstError) firstError = res.kind === "imei" && !res.luhnOk ? res.error : t("errValidImei");
        }
      } else if (f.primaryDevice) {
        const res = analyzeLocalizedIdentifier(val);
        if (!res.valid) {
          allFilled = false;
          if (!firstError) firstError = res.error;
        }
      } else if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        allFilled = false;
        if (!firstError) firstError = t("errValidEmailFor", { label: f.label });
      } else if (f.type === "number") {
        const numVal = Number(val);
        const minV = f.min !== undefined ? f.min : 1;
        const maxV = f.max !== undefined ? f.max : 999999;
        if (!Number.isFinite(numVal) || numVal < minV || numVal > maxV) {
          allFilled = false;
          if (!firstError) firstError = t("errNumberRange", { label: f.label, min: minV, max: maxV });
        } else if (f.name.toLowerCase() === "qnt") {
          qnt = Math.floor(numVal);
        }
      }
    }

    if ((f.primaryDevice || (f.deviceField && idx === 0)) && !primaryIdentifier && val) {
      primaryIdentifier = val;
    }
    if (f.type !== "password" && f.type !== "number" && !firstNonPassValue && val) {
      firstNonPassValue = val;
    }
    if (val && f.name.toLowerCase() !== "imei") {
      customInputs[f.name] = val;
    }
  });

  if (!primaryIdentifier) primaryIdentifier = firstNonPassValue;
  const ready = svc && svc.isRent && !fields.length ? true : allFilled && !firstError;
  return {
    fields,
    valuesMap,
    customInputs,
    qnt,
    primaryIdentifier,
    hasDeviceField,
    allFilled: ready,
    firstError,
  };
}

/* ---------------- Auth Screen (Sign In + Register OTP) ---------------- */
function updateAuthButtonLabel() {
  const btn = $("authSubmit");
  if (!btn || btn.disabled) return;
  if (state.account.authMode === "register") {
    btn.textContent = state.account.regPendingEmail ? t("btnVerifyLoginDashboard") : t("btnSendVerifyCode");
  } else {
    btn.textContent = state.account.pendingToken ? t("btnVerify2faLogin") : t("btnLoginDashboard");
  }
}

let sessionPassForBio = "";

function paintAuth() {
  const canInstall = !isNativeAppRuntime() && !!getDeferredInstallPrompt();
  $("authInstallSep").hidden = !canInstall;
  $("authInstallBtn").hidden = !canInstall;

  const isReg = state.account.authMode === "register";
  const seg = $("authModeSeg");
  if (seg) seg.classList.toggle("right", isReg);
  if ($("authModeLoginBtn")) $("authModeLoginBtn").classList.toggle("on", !isReg);
  if ($("authModeRegBtn")) $("authModeRegBtn").classList.toggle("on", isReg);
  if ($("authLoginPane")) $("authLoginPane").hidden = isReg;
  if ($("authRegPane")) $("authRegPane").hidden = !isReg;

  const hasOtpStep = false;
  if ($("regFieldsStep")) $("regFieldsStep").hidden = true;
  if ($("regOtpStep")) $("regOtpStep").hidden = true;
  if ($("regOtpTarget")) {
    $("regOtpTarget").textContent = state.account.regPendingEmail
      ? t("regCodeSentTo", { email: state.account.regPendingEmail })
      : t("regOtpDefault");
  }
  if ($("authSub")) {
    $("authSub").textContent = isReg
      ? hasOtpStep
        ? t("authSubRegOtp")
        : t("authSubReg")
      : t("authSubLogin");
  }
  const bioBtn = $("authFaceIdBtn");
  const bioLbl = $("authFaceIdLabel");
  if (bioBtn && bioLbl) {
    bioBtn.hidden = isReg || !!state.account.pendingToken;
    const meta = Biometric && typeof Biometric.getMeta === "function" ? Biometric.getMeta() : null;
    bioBtn.classList.toggle("linked", Boolean(meta && meta.enabled));
    bioLbl.textContent = meta && meta.enabled && meta.username
      ? t("btnFaceIdUser", { user: meta.username })
      : t("btnFaceId");
  }
  updateAuthButtonLabel();
}

function setAuthMode(mode) {
  state.account.authMode = mode === "register" ? "register" : "login";
  const msg = $("authMsg");
  if (msg) {
    msg.className = "auth-msg";
    msg.textContent = "";
  }
  paintAuth();
}

async function handleRegisterSubmit() {
  const regUrl = "https://www.gsmunlock247.com/index.php/register";
  const w = window.open(regUrl, "_blank", "noopener");
  if (!w) {
    window.location.href = regUrl;
  }
  return;
}

async function _legacyHandleRegisterSubmit() {
  const msg = $("authMsg");
  const btn = $("authSubmit");
  msg.className = "auth-msg";
  msg.textContent = "";

  if (state.account.regPendingEmail) {
    const otp = ($("regOtp") && $("regOtp").value.trim()) || "";
    if (!otp) {
      msg.className = "auth-msg err";
      msg.textContent = t("errEnterRegOtp");
      return;
    }
    btn.disabled = true;
    btn.textContent = t("btnVerifyingAccount");
    try {
      const { data } = await ApiClient.registerVerify(state.account.serverBase, {
        email: state.account.regPendingEmail,
        otp,
      });
      if (!data.success || !data.token) {
        msg.className = "auth-msg err";
        msg.textContent = localizeMsg(data.message) || t("errInvalidOtp");
        return;
      }
      state.account.token = data.token;
      state.account.user = data.user;
      state.account.regPendingEmail = "";
      state.account.regDraft = null;
      state.account.authMode = "login";
      if ($("regPass")) $("regPass").value = "";
      if ($("regOtp")) $("regOtp").value = "";
      btn.textContent = t("btnSyncingServices");
      await syncUserProfileAndServices();
      showToast(t("toastWelcome", { user: state.account.user.username }));
      show("home");
      syncOrders(true);
    } catch (e) {
      msg.className = "auth-msg err";
      msg.textContent = t("errVerifyReg");
    } finally {
      btn.disabled = false;
      updateAuthButtonLabel();
    }
    return;
  }

  const username = ($("regUser") && $("regUser").value.trim()) || "";
  const email = ($("regEmail") && $("regEmail").value.trim().toLowerCase()) || "";
  const password = ($("regPass") && $("regPass").value) || "";

  if (username.length < 3 || username.length > 32 || /\s/.test(username)) {
    msg.className = "auth-msg err";
    msg.textContent = t("errUsernameRule");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    msg.className = "auth-msg err";
    msg.textContent = t("errEmailValid");
    return;
  }
  if (password.length < 6) {
    msg.className = "auth-msg err";
    msg.textContent = t("errPasswordMin");
    return;
  }

  btn.disabled = true;
  btn.textContent = t("btnSendingCode");
  try {
    const { data } = await ApiClient.registerRequest(state.account.serverBase, {
      username,
      email,
      password,
      currency: "USD",
    });
    if (!data.success) {
      msg.className = "auth-msg err";
      msg.textContent = localizeMsg(data.message) || t("errRegisterFail");
      return;
    }
    state.account.regPendingEmail = data.email || email;
    state.account.regDraft = { username, email, password };
    paintAuth();
    msg.className = "auth-msg ok";
    msg.textContent = localizeMsg(data.message) || t("regCodeSentTo", { email: state.account.regPendingEmail });
    if ($("regOtp")) {
      $("regOtp").value = "";
      $("regOtp").focus();
    }
  } catch (e) {
    msg.className = "auth-msg err";
    msg.textContent = t("errReachServer");
  } finally {
    btn.disabled = false;
    updateAuthButtonLabel();
  }
}

async function resendRegisterOtp() {
  const draft = state.account.regDraft;
  const msg = $("authMsg");
  if (!draft) {
    state.account.regPendingEmail = "";
    paintAuth();
    return;
  }
  msg.className = "auth-msg";
  msg.textContent = t("msgResendingCode");
  try {
    const { data } = await ApiClient.registerRequest(state.account.serverBase, {
      username: draft.username,
      email: draft.email,
      password: draft.password,
      currency: "USD",
    });
    msg.className = data.success ? "auth-msg ok" : "auth-msg err";
    msg.textContent = localizeMsg(data.message) || (data.success ? t("msgNewCodeSent") : t("errResendFail"));
  } catch (e) {
    msg.className = "auth-msg err";
    msg.textContent = t("errReachServer");
  }
}

let activeSyncPromise = null;
let sessionLogoutInFlight = false;
let sessionVerifyInFlight = false;

function isAuthInvalidResponse(resp) {
  if (!resp) return false;
  if (resp.status === 401 || resp.status === 403) return true;
  if (resp.data && resp.data.requireAuth) return true;
  const code = String((resp.data && resp.data.code) || "").toUpperCase();
  return code === "PASSWORD_CHANGED" || code === "TOKEN_REVOKED" || code === "TOKEN_INVALID" || code === "SESSION_INVALIDATED" || code === "ACCOUNT_SUSPENDED";
}

async function forceSessionLogout(code = "SESSION_INVALIDATED", serverMsg = "") {
  if (sessionLogoutInFlight) return;
  sessionLogoutInFlight = true;
  try {
    state.lastSyncStatus = 401;
    clearTimeout(bgOrderMonitorTimer);
    bgOrderMonitorTimer = 0;
    clearDepositPollTimer();
    closeLangMenus();
    closeSlideMenu();
    ["accountModal", "depositModal", "deleteAccountModal", "notifModal", "localToolModal", "legalModal", "installModal", "bulkResultModal", "sheet"].forEach((id) => {
      if ($(id)) $(id).classList.remove("on");
    });

    const upperCode = String(code || "").toUpperCase();
    const shouldRevokeBio = upperCode === "PASSWORD_CHANGED" || upperCode === "ACCOUNT_SUSPENDED" || upperCode === "TOKEN_REVOKED";
    if (shouldRevokeBio && Biometric && typeof Biometric.disable === "function") {
      await Biometric.disable({
        apiClient: ApiClient,
        serverBase: state.account.serverBase,
        token: state.account.token,
      }).catch(() => null);
    }

    const msgText =
      upperCode === "ACCOUNT_SUSPENDED"
        ? t("toastAccountSuspended")
        : upperCode === "PASSWORD_CHANGED"
          ? t("toastPasswordChanged")
          : localizeMsg(serverMsg) || t("toastPasswordChanged");

    await signOut({
      skipLogout: true,
      toastText: msgText,
      authNotice: msgText,
    });
    if ($("authMsg")) {
      $("authMsg").className = "auth-msg err";
      $("authMsg").textContent = msgText;
    }
  } finally {
    sessionLogoutInFlight = false;
  }
}

async function verifyActiveSessionNow() {
  if (!state.account.token || sessionVerifyInFlight || sessionLogoutInFlight) return true;
  sessionVerifyInFlight = true;
  try {
    const meResp = await ApiClient.me(state.account.serverBase, state.account.token).catch(() => null);
    if (isAuthInvalidResponse(meResp)) {
      await forceSessionLogout(meResp?.data?.code, meResp?.data?.message);
      return false;
    }
    if (meResp && meResp.data && meResp.data.success && meResp.data.user) {
      state.account.user = meResp.data.user;
      save();
      if ($("home") && $("home").classList.contains("on")) paintHome();
      if ($("accountModal") && $("accountModal").classList.contains("on")) paintAccountModalFields(true);
      return true;
    }
    return true;
  } finally {
    sessionVerifyInFlight = false;
  }
}

async function syncUserProfileAndServices(opts = {}) {
  if (!state.account.token) return false;
  if (activeSyncPromise && !opts.force) {
    return activeSyncPromise;
  }

  const run = (async () => {
    state.lastSyncStatus = 0;

    // SECURITY: Always verify active login session (/me) FIRST before fetching services or showing dashboard.
    const freshMeResp = await ApiClient.me(state.account.serverBase, state.account.token).catch(() => null);
    if (isAuthInvalidResponse(freshMeResp)) {
      state.lastSyncStatus = freshMeResp.status || 401;
      await forceSessionLogout(freshMeResp?.data?.code, freshMeResp?.data?.message);
      return false;
    }

    const meData = freshMeResp && freshMeResp.data;
    const updatedUser = Boolean(meData && meData.success && meData.user);
    if (updatedUser) {
      state.account.user = meData.user;
    }
    let curUser = state.account.user;

    const svcResp = await ApiClient.services(state.account.serverBase, {
      token: state.account.token,
      apiKey: effectivePhpKey(),
      dhruKey: effectiveDhruKey(),
      username: (curUser && curUser.username) || "",
    }).catch(() => null);

    if (isAuthInvalidResponse(svcResp) && !svcResp?.data?.success) {
      state.lastSyncStatus = svcResp.status || 401;
      await forceSessionLogout(svcResp?.data?.code, svcResp?.data?.message);
      return false;
    }
    if (curUser && curUser.username) {
      syncUserAvatar(Boolean(opts.force)).catch(() => null);
    }
    syncNotifications({ silent: true }).catch(() => null);

    let svcData = svcResp && svcResp.data;
    let hasValidCatalog = Boolean(svcData && svcData.success && Array.isArray(svcData.services));
    let freshCatalog = Boolean(hasValidCatalog && svcData.services.length > 0);
    if (!hasValidCatalog && !opts.noRetry && state.services.length === 0) {
      await new Promise((r) => setTimeout(r, 400));
      const retryResp = await ApiClient.services(state.account.serverBase, {
        token: state.account.token,
        apiKey: effectivePhpKey(),
        dhruKey: effectiveDhruKey(),
        username: (curUser && curUser.username) || "",
      }).catch(() => null);
      if (retryResp && retryResp.status === 401 && !retryResp?.data?.success) {
        state.lastSyncStatus = 401;
        return false;
      }
      if (retryResp && retryResp.data && retryResp.data.success && Array.isArray(retryResp.data.services)) {
        svcResp = retryResp;
        svcData = retryResp.data;
        hasValidCatalog = true;
        freshCatalog = svcData.services.length > 0;
      }
    }
    if (hasValidCatalog) {
      const filteredServices = filterServicesForAppStore(svcData.services);
      state.services = filteredServices;
      state.groups = svcData.groups || [];
      state.lastSvcSyncAt = Date.now();
      state.lastSyncStatus = 200;
      const uname = (state.account.user && state.account.user.username) || "account";
      const urole = (state.account.user && state.account.user.role) || "User";
      state.source = `@${uname} (${urole}) · ${filteredServices.length} services`;
      if (filteredServices.length === 0) {
        state.serviceId = 0;
        state.fieldValues = {};
      } else if (!state.services.some((s) => Number(s.id) === Number(state.serviceId))) {
        const favIds = getFavoriteIds();
        const firstFav = favIds.find((fid) => state.services.some((s) => Number(s.id) === Number(fid)));
        state.serviceId = firstFav ? Number(firstFav) : Number(state.services[0].id);
      }
      cacheAccountCatalogSnapshot();
    } else if (updatedUser && !state.services.length) {
      restoreAccountCatalogCache();
    }

    if (opts.requireServices && !freshCatalog && !state.services.length) {
      return false;
    }

    if (updatedUser || hasValidCatalog) {
      save();
      return true;
    }

    return Boolean(state.account.user && state.services.length);
  })();

  activeSyncPromise = run;
  try {
    return await run;
  } finally {
    if (activeSyncPromise === run) {
      activeSyncPromise = null;
    }
  }
}

async function handleAuthSubmit() {
  if (state.account.authMode === "register") {
    return handleRegisterSubmit();
  }
  const msg = $("authMsg");
  const btn = $("authSubmit");
  msg.className = "auth-msg";
  msg.textContent = "";

  if (state.account.pendingToken) {
    const otp = $("authOtp").value.trim();
    if (!otp) {
      msg.className = "auth-msg err";
      msg.textContent = t("errEnter2fa");
      return;
    }
    btn.disabled = true;
    btn.textContent = t("btnVerifying2fa");
    try {
      const { data } = await ApiClient.verifyOtp(state.account.serverBase, {
        pending_token: state.account.pendingToken,
        otp_code: otp,
      });
      if (!data.success || !data.token) {
        msg.className = "auth-msg err";
        msg.textContent = localizeMsg(data.message) || t("errInvalid2fa");
        return;
      }
      state.account.token = data.token;
      state.account.user = data.user;
      state.account.pendingToken = "";
      $("authOtpWrap").hidden = true;
      btn.textContent = t("btnLoadingDashboard");
      await syncUserProfileAndServices();
      showToast(t("toastSignedIn"));
      show("home");
    } catch (e) {
      msg.className = "auth-msg err";
      msg.textContent = t("errCannotConnect");
    } finally {
      btn.disabled = false;
      updateAuthButtonLabel();
    }
    return;
  }

  const username = $("authUser").value.trim();
  const password = $("authPass").value;
  if (!username || !password) {
    msg.className = "auth-msg err";
    msg.textContent = t("errEnterUserPass");
    return;
  }

  btn.disabled = true;
  btn.textContent = t("btnSigningIn");
  try {
    const { data } = await ApiClient.login(state.account.serverBase, { username, password });
    if (!data.success) {
      msg.className = "auth-msg err";
      msg.textContent = localizeMsg(data.message) || t("errWrongCredentials");
      return;
    }
    if (data.otp_required) {
      state.account.pendingToken = data.pending_token;
      $("authOtpWrap").hidden = false;
      $("authOtp").focus();
      msg.textContent = t("msg2faEnabled");
      return;
    }
    state.account.token = data.token;
    state.account.user = data.user;
    state.account.pendingToken = "";
    sessionPassForBio = password;
    btn.textContent = t("btnLoadingDashboard");
    await syncUserProfileAndServices({ force: true });
    $("authPass").value = "";
    showToast(t("toastWelcome", { user: state.account.user.username }));
    show("home");
    syncOrders(true);
    schedulePendingOrdersMonitor(1200);
  } catch (e) {
    msg.className = "auth-msg err";
    msg.textContent = t("errReachServer");
  } finally {
    btn.disabled = false;
    updateAuthButtonLabel();
  }
}

async function handleFaceIdLogin() {
  const msg = $("authMsg");
  const bioBtn = $("authFaceIdBtn");
  const bioLbl = $("authFaceIdLabel");
  if (msg) {
    msg.className = "auth-msg";
    msg.textContent = "";
  }
  if (!Biometric) {
    if (msg) {
      msg.className = "auth-msg err";
      msg.textContent = t("errBioUnavailable");
    }
    return;
  }

  const meta = Biometric.getMeta();
  const typedUser = $("authUser") ? $("authUser").value.trim() : "";
  const typedPass = $("authPass") ? $("authPass").value : "";

  if ((!meta || !meta.enabled) && typedUser && typedPass) {
    bioBtn.disabled = true;
    bioLbl.textContent = t("btnFaceIdLinking");
    try {
      const { data } = await ApiClient.login(state.account.serverBase, { username: typedUser, password: typedPass });
      if (!data.success) {
        msg.className = "auth-msg err";
        msg.textContent = localizeMsg(data.message) || t("errWrongCredentials");
        return;
      }
      if (data.otp_required) {
        state.account.pendingToken = data.pending_token;
        $("authOtpWrap").hidden = false;
        $("authOtp").focus();
        msg.textContent = t("errFaceIdNeed2fa");
        return;
      }
      state.account.token = data.token;
      state.account.user = data.user;
      sessionPassForBio = typedPass;
      try {
        await Biometric.enroll({
          apiClient: ApiClient,
          serverBase: state.account.serverBase,
          token: data.token,
          username: (data.user && data.user.username) || typedUser,
          password: typedPass,
        });
      } catch (bioErr) {
        showToast(bioErr.message || t("toastFaceIdSkipped"));
      }
      await syncUserProfileAndServices({ force: true });
      $("authPass").value = "";
      showToast(t("toastFaceIdEnabled", { user: state.account.user.username }));
      show("home");
      syncOrders(true);
      schedulePendingOrdersMonitor(1200);
    } catch (e) {
      msg.className = "auth-msg err";
      msg.textContent = t("errCannotConnect");
    } finally {
      bioBtn.disabled = false;
      paintAuth();
    }
    return;
  }

  if (!meta || !meta.enabled) {
    if (msg) {
      msg.className = "auth-msg err";
      msg.textContent = t("errFaceIdLinkFirst");
    }
    if ($("authUser") && !typedUser) $("authUser").focus();
    else if ($("authPass") && !typedPass) $("authPass").focus();
    return;
  }

  bioBtn.disabled = true;
  bioLbl.textContent = t("btnFaceIdVerifying");
  try {
    const res = await Biometric.authenticate({
      apiClient: ApiClient,
      serverBase: state.account.serverBase,
    });
    if (!res || !res.ok || !res.authData) {
      msg.className = "auth-msg err";
      msg.textContent = (res && localizeMsg(res.error)) || t("errFaceIdFailed");
      return;
    }
    const data = res.authData;
    if (data.otp_required) {
      state.account.pendingToken = data.pending_token;
      $("authOtpWrap").hidden = false;
      $("authOtp").focus();
      msg.textContent = t("msg2faEnabled");
      return;
    }
    if (!data.success || !data.token) {
      msg.className = "auth-msg err";
      msg.textContent = localizeMsg(data.message) || t("errFaceIdRejected");
      return;
    }
    state.account.token = data.token;
    state.account.user = data.user;
    state.account.pendingToken = "";
    bioLbl.textContent = t("btnLoadingDashboard");
    await syncUserProfileAndServices({ force: true });
    showToast(`Face ID · @${(state.account.user && state.account.user.username) || meta.username}`);
    show("home");
    syncOrders(true);
    schedulePendingOrdersMonitor(1200);
  } catch (err) {
    msg.className = "auth-msg err";
    msg.textContent = (err && err.message && /cancel|abort|notallowed/i.test(err.message))
      ? t("errFaceIdCancelled")
      : (err && localizeMsg(err.message)) || t("errFaceIdVerify");
  } finally {
    bioBtn.disabled = false;
    paintAuth();
  }
}

/* ---------------- Home Painting ---------------- */
function parseBulkIdentifiers(raw) {
  const seen = new Set();
  const out = [];
  String(raw || "")
    .split(/[\r\n,;\t\s]+/)
    .forEach((part) => {
      const clean = part.trim();
      if (!clean) return;
      const key = clean.toUpperCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    });
  return out;
}

function setCheckButtonState({ svc, priceText, loading, labelOverride }) {
  const btn = $("checkBtn");
  if (!btn) return;
  const ico = $("checkBtnIco");
  const lbl = $("checkBtnLabel");
  const text = loading
    ? t("btnPlacingOrder")
    : labelOverride
      ? labelOverride
      : svc && svc.id
        ? t("btnPlaceOrderPrice", { price: priceText })
        : t("btnPlaceOrder");
  if (ico && lbl) {
    ico.innerHTML = loading ? ICONS.spinner : ICONS.order;
    lbl.textContent = text;
  } else {
    btn.innerHTML = `<span class="go-ico" id="checkBtnIco" aria-hidden="true">${loading ? ICONS.spinner : ICONS.order}</span><span id="checkBtnLabel">${escapeHtml(text)}</span>`;
  }
  btn.classList.toggle("is-loading", !!loading);
  btn.disabled = !!loading;
}

function paintHome() {
  const user = state.account.user || { username: "account", role: "User", balance: "0.00" };
  const bal = userBalanceNum();
  const odRemain = userOverdueRemainNum();
  const spendable = spendableBalanceNum();
  const svc = currentService();
  const priceText = formatPrice(svc.price);

  $("tierPill").textContent = localizeRole(user.role || "User").toUpperCase();
  $("walletUserLabel").textContent = odRemain > 0.00001 ? `@${user.username} · OD +${formatCredit(odRemain)}` : `@${user.username}`;
  $("creditVal").textContent = formatCredit(bal);
  $("creditVal").classList.toggle("low", spendable <= 0);
  $("svcCountPill").textContent = t("servicesCount", { count: state.services.length });
  paintAllUserAvatars();
  updateNotificationBadge();

  renderServiceInputs(svc);
  const collected = collectServiceInputs(svc);

  const kickerEl = $("homePanelKicker");
  if (kickerEl) {
    kickerEl.hidden = collected.hasDeviceField;
    if (!collected.hasDeviceField) {
      const labelTxt = svc.isRent && !collected.fields.length
        ? t("panelOrderReady")
        : collected.fields.length > 1
          ? t("panelServiceInputs")
          : (collected.fields[0].label || t("fieldImeiSerial")).toUpperCase();
      kickerEl.innerHTML = `<b>◆</b> ${escapeHtml(labelTxt)}`;
    }
  }

  const hasService = Boolean(svc && svc.id);
  $("svcName").textContent = svc.name;
  $("svcBlurb").textContent = hasService
    ? `${serviceChannelLabel(svc)} · ${svc.group || t("svcGroupCheck")}`
    : (svc.blurb || t("noServicesBlurb"));
  $("svcPrice").innerHTML = hasService
    ? `<span class="price-tag">${priceText}</span><span class="price-sub">${escapeHtml(t("btnChange"))} ${ICONS.chevronDown}</span>`
    : `<span class="price-sub">${escapeHtml(t("btnSelect"))} ${ICONS.chevronDown}</span>`;
  $("svcPrice").classList.toggle("free", hasService && svc.free);
  $("svcPrice").classList.toggle("paid", hasService && !svc.free);
  renderHomeFavorites();

  const svcIcoEl = $("svcIco");
  if (svcIcoEl) {
    svcIcoEl.className = "ico brand-ico";
    const brandSrc = circularBrandSrc();
    const curImg = svcIcoEl.querySelector("img.brand-logo-img");
    if (!curImg) {
      svcIcoEl.innerHTML = `<img class="brand-logo-img" src="${brandSrc}" ${BRAND_ONERROR} alt="GsmUnlock247">`;
    } else if (curImg.getAttribute("src") !== brandSrc) {
      curImg.setAttribute("src", brandSrc);
    }
  }

  const isBulk = collected.hasDeviceField && state.inputMode === "bulk";
  const modeSeg = $("inputModeSeg");
  if (modeSeg) modeSeg.hidden = !collected.hasDeviceField;
  if ($("modeSingleBtn")) {
    $("modeSingleBtn").textContent = t("modeSingle");
    $("modeSingleBtn").classList.toggle("on", !isBulk);
    $("modeSingleBtn").setAttribute("aria-selected", String(!isBulk));
  }
  if ($("modeBulkBtn")) {
    $("modeBulkBtn").textContent = t("modeBulk");
    $("modeBulkBtn").classList.toggle("on", isBulk);
    $("modeBulkBtn").setAttribute("aria-selected", String(isBulk));
  }
  if ($("svcInputsWrap")) $("svcInputsWrap").hidden = isBulk;
  if ($("bulkInputsWrap")) $("bulkInputsWrap").hidden = !isBulk;
  if ($("bulkImeiInput")) {
    $("bulkImeiInput").placeholder = t("bulkPlaceholder");
    if ($("bulkImeiInput").value !== state.bulkIdentifiersText) {
      $("bulkImeiInput").value = state.bulkIdentifiersText;
    }
  }
  if ($("bulkPasteBtn")) $("bulkPasteBtn").textContent = t("bulkPaste");
  if ($("bulkClearBtn")) $("bulkClearBtn").textContent = t("bulkClear");

  const mediaRow = $("mediaScanRow");
  if (mediaRow) mediaRow.hidden = !collected.hasDeviceField || isBulk;

  const bulkItems = isBulk ? parseBulkIdentifiers(state.bulkIdentifiersText) : [];
  const bulkTotalCost = isBulk ? bulkItems.length * Number(svc.price || 0) : svc.price;
  if ($("bulkCountPill")) {
    $("bulkCountPill").textContent = t("bulkCountSummary", {
      count: bulkItems.length,
      total: formatPrice(bulkTotalCost),
    });
  }

  const v = rawId();
  const analysis = v ? analyzeLocalizedIdentifier(v) : { valid: false, kind: "", luhnOk: false, formatHint: "" };
  const pill = $("readyPill");
  pill.classList.remove("on", "err");
  if (isBulk) {
    if (bulkItems.length > 0) {
      pill.classList.add("on");
      pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("bulkReadyPill", { count: bulkItems.length }))}`;
    } else {
      pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillStandby"))}`;
    }
  } else if (svc.isRent && !collected.fields.length) {
    pill.classList.add("on");
    pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillReady"))}`;
  } else if (collected.hasDeviceField) {
    if (collected.allFilled) {
      pill.classList.add("on");
      const tag = analysis.kind === "imei" ? "IMEI" : analysis.kind === "serial" ? "SERIAL" : "INPUT";
      pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillIdReady", { tag }))}`;
    } else if (v.length > 0 && analysis.kind === "imei" && !analysis.luhnOk) {
      pill.classList.add("err");
      pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillChecksum"))}`;
    } else if (v.length > 0) {
      pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillWait"))}`;
    } else {
      pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillStandby"))}`;
    }
  } else if (collected.allFilled) {
    pill.classList.add("on");
    pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillReady"))}`;
  } else {
    pill.innerHTML = `<i class="ready-dot"></i> ${escapeHtml(t("pillStandby"))}`;
  }

  const hint = $("idHint");
  const showWarnHint = !isBulk && collected.hasDeviceField && v.length >= 14 && analysis.kind === "imei" && !analysis.luhnOk;
  hint.hidden = !showWarnHint;
  if (showWarnHint) {
    hint.textContent = analysis.error || t("idChecksumDigitErr");
    hint.classList.remove("ok");
    hint.classList.add("warn");
  } else {
    hint.textContent = "";
    hint.classList.remove("ok", "warn");
  }

  const effectiveCost = isBulk ? bulkTotalCost : svc.price;
  const effectivePriceText = formatPrice(effectiveCost);
  const insufficient = svc.id > 0 && effectiveCost > 0 && spendable + 0.00001 < effectiveCost;
  const costEl = $("costNotice");
  costEl.className = "cost-notice";
  if (!svc.id) {
    costEl.textContent = t("tapRefreshSync");
  } else if (insufficient) {
    costEl.classList.add("warn");
    costEl.innerHTML = `<span>${escapeHtml(t("costInsufficient", { price: effectivePriceText, bal: formatCredit(spendable) }))}</span>`;
  } else if (svc.free) {
    costEl.classList.add("free");
    costEl.innerHTML = `<span>${escapeHtml(localizeDelivery(svc.delivery) || t("svcDeliveryInstant"))}</span><span>${escapeHtml(t("costFree"))}</span>`;
  } else {
    const remain = Math.max(0, spendable - effectiveCost);
    costEl.innerHTML = `<span>${escapeHtml(localizeDelivery(svc.delivery) || t("svcDeliveryInstant"))}</span><span>${escapeHtml(t("costAfter", { remain: formatCredit(remain) }))}</span>`;
  }

  const canRun = svc.id > 0 && (isBulk ? bulkItems.length > 0 : collected.allFilled) && !insufficient;
  const btn = $("checkBtn");
  btn.classList.toggle("ready", canRun && !state.checkingBusy);
  btn.classList.toggle("standby", !canRun && !state.checkingBusy);
  const btnOverride = isBulk && svc.id > 0 && bulkItems.length > 0
    ? t("bulkPlaceOrders", { count: bulkItems.length, total: effectivePriceText })
    : "";
  setCheckButtonState({ svc, priceText, loading: !!state.checkingBusy, labelOverride: btnOverride });

  const totalCount = state.liveOrders.length || state.history.length;
  const badge = $("histFabBadge");
  if (totalCount > 0) {
    badge.hidden = false;
    badge.textContent = String(totalCount);
  } else {
    badge.hidden = true;
  }
}

/* ---------------- Optional App Tour Carousel ---------------- */
function getSlides() {
  return [
    {
      kicker: t("slide1Kicker"),
      title: t("slide1Title"),
      copy: t("slide1Copy"),
      render: () => `
        <div class="phone-notch"></div>
        <div class="inner">
          <div>
            <div style="margin-top:6px"><img src="${circularBrandSrc()}" ${BRAND_ONERROR} width="42" height="42" style="border-radius:50%"></div>
            <div style="font-weight:700;font-size:13px;margin-top:4px">GsmUnlock247</div>
            <div style="font-size:8.5px;color:#8a8a96;letter-spacing:.1em">${escapeHtml(t("slide1Sub"))}</div>
          </div>
          <div class="mini-card">
            <div style="display:flex;justify-content:space-between;font-size:9px;margin-bottom:4px"><span>${escapeHtml(t("slide1Tier"))}</span><b style="color:#3dde8a">$24.50</b></div>
            <div style="display:flex;gap:6px;align-items:center;padding:6px;border-radius:8px;background:rgba(76,195,255,.1)">
              <span class="ico blue sm">${ICONS.layers}</span>
              <div><strong>${escapeHtml(t("slide1Svc"))}</strong><div style="font-size:9px;color:#3dde8a">${escapeHtml(t("slide1PriceMeta"))}</div></div>
            </div>
          </div>
          <div class="mini-btn">${escapeHtml(t("slide1Cta"))}</div>
        </div>`,
    },
    {
      kicker: t("slide2Kicker"),
      title: t("slide2Title"),
      copy: t("slide2Copy"),
      render: () => `
        <div class="phone-notch"></div>
        <div class="inner">
          <div style="font-weight:700;font-size:13px;text-align:left">${escapeHtml(t("slide2Heading"))}</div>
          <div class="mini-card" style="display:grid;gap:6px;font-size:10px;text-align:left">
            <div style="display:flex;justify-content:space-between"><span>FMI On/Off S2</span><b>$0.02</b></div>
            <div style="display:flex;justify-content:space-between"><span>Carrier + SIM-Lock</span><b>$0.05</b></div>
            <div style="display:flex;justify-content:space-between"><span>Apple Full GSX</span><b>$1.50</b></div>
          </div>
          <div style="font-size:9px;color:#3dde8a">● ${escapeHtml(t("slide2Badge"))}</div>
        </div>`,
    },
    {
      kicker: t("slide3Kicker"),
      title: t("slide3Title"),
      copy: t("slide3Copy"),
      render: () => `
        <div class="phone-notch"></div>
        <div class="inner">
          <div style="margin:6px auto 0;width:36px;height:66px;border-radius:10px;background:linear-gradient(155deg,#ff7038,#ff4b7a);border:1.5px solid rgba(255,255,255,.5)"></div>
          <div>
            <div style="font-weight:700;font-size:12px">iPhone 15 128GB Blue</div>
            <div style="display:inline-flex;align-items:center;gap:3px;font-size:9px;color:#3dde8a;margin-top:2px">${ICONS.check} ${escapeHtml(t("slide3Verdict"))}</div>
          </div>
          <div class="mini-card" style="display:grid;gap:5px;font-size:10px">
            <div style="display:flex;justify-content:space-between"><span>${escapeHtml(t("slide3Lock"))}</span><b style="color:#3dde8a">${escapeHtml(t("slide3LockVal"))} ●</b></div>
            <div style="display:flex;justify-content:space-between"><span>${escapeHtml(t("slide3Remain"))}</span><b>$24.48</b></div>
          </div>
        </div>`,
    },
  ];
}

function paintSlide() {
  const slideList = getSlides();
  const idx = state.slide % slideList.length;
  const s = slideList[idx];
  $("slideCopy").innerHTML = `<div class="kicker"><b>◆</b> ${escapeHtml(s.kicker)}</div><h2>${escapeHtml(s.title)}</h2><p>${escapeHtml(s.copy)}</p>`;
  const phone = $("slidePhone");
  phone.classList.remove("slide-anim");
  void phone.offsetWidth;
  phone.classList.add("slide-anim");
  phone.innerHTML = s.render();

  const next1 = slideList[idx + 1];
  const next2 = slideList[idx + 2];
  $("phoneStack1").style.opacity = next1 ? "0.55" : "0";
  $("phoneStack1").innerHTML = next1 ? next1.render() : "";
  $("phoneStack2").style.opacity = next2 ? "0.24" : "0";
  $("phoneStack2").innerHTML = next2 ? next2.render() : "";

  $("dots").innerHTML = slideList
    .map((_, i) => `<button type="button" aria-label="Slide ${i + 1}" class="${i === idx ? "on" : ""}" data-slide="${i}"></button>`)
    .join("");
  $("dots").querySelectorAll("[data-slide]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      state.slide = Number(btn.dataset.slide);
      paintSlide();
    };
  });
  $("onboardHint").textContent = idx === slideList.length - 1 ? t("onboardHintBack") : t("onboardHintNext");
}

function nextSlide() {
  const slideList = getSlides();
  if (state.slide < slideList.length - 1) {
    state.slide++;
    paintSlide();
    return;
  }
  show(state.account.token ? "home" : "auth");
}

function prevSlide() {
  if (state.slide > 0) {
    state.slide--;
    paintSlide();
  }
}

/* ---------------- Service Catalog ---------------- */
function buildFallbackGroups(allList) {
  const byGroup = new Map();
  allList.forEach((s) => {
    const gname = String((s && s.group) || "API Services").trim() || "API Services";
    if (!byGroup.has(gname)) byGroup.set(gname, []);
    byGroup.get(gname).push({ id: s.id });
  });
  return [...byGroup.entries()].map(([name, items]) => ({ name, items }));
}

let catTabsSuppressClickUntil = 0;

function syncCatTabsScrollNav() {
  const wrapEl = $("catTabsWrap");
  const tabsEl = $("catTabs");
  const prevBtn = $("catPrevBtn");
  const nextBtn = $("catNextBtn");
  if (!wrapEl || !tabsEl) return;
  const maxScroll = Math.max(0, tabsEl.scrollWidth - tabsEl.clientWidth);
  const left = tabsEl.scrollLeft;
  const hasPrev = maxScroll > 6 && left > 4;
  const hasNext = maxScroll > 6 && left < maxScroll - 4;
  wrapEl.classList.toggle("has-prev", hasPrev);
  wrapEl.classList.toggle("has-next", hasNext);
  if (prevBtn) prevBtn.hidden = !hasPrev;
  if (nextBtn) nextBtn.hidden = !hasNext;
}

function initCatTabsSwipe() {
  const tabsEl = $("catTabs");
  const prevBtn = $("catPrevBtn");
  const nextBtn = $("catNextBtn");
  if (!tabsEl || tabsEl.dataset.swipeWired === "1") return;
  tabsEl.dataset.swipeWired = "1";

  let dragging = false;
  let moved = false;
  let startX = 0;
  let startScroll = 0;

  tabsEl.addEventListener("scroll", syncCatTabsScrollNav, { passive: true });
  tabsEl.addEventListener(
    "wheel",
    (e) => {
      if (tabsEl.scrollWidth <= tabsEl.clientWidth) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta !== 0) {
        e.preventDefault();
        tabsEl.scrollLeft += delta;
        syncCatTabsScrollNav();
      }
    },
    { passive: false }
  );

  tabsEl.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.button !== 0) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startScroll = tabsEl.scrollLeft;
  });

  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 4) {
      moved = true;
      tabsEl.classList.add("dragging");
    }
    if (moved) {
      tabsEl.scrollLeft = startScroll - dx;
    }
  });

  const endDrag = () => {
    if (!dragging) return;
    if (moved) catTabsSuppressClickUntil = Date.now() + 120;
    dragging = false;
    moved = false;
    tabsEl.classList.remove("dragging");
  };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  tabsEl.addEventListener(
    "click",
    (e) => {
      if (Date.now() < catTabsSuppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );

  if (prevBtn) {
    prevBtn.onclick = () => {
      tabsEl.scrollBy({ left: -Math.max(160, Math.round(tabsEl.clientWidth * 0.65)), behavior: "smooth" });
    };
  }
  if (nextBtn) {
    nextBtn.onclick = () => {
      tabsEl.scrollBy({ left: Math.max(160, Math.round(tabsEl.clientWidth * 0.65)), behavior: "smooth" });
    };
  }
}

function renderCatalog() {
  initCatTabsSwipe();
  const q = ($("filter").value || "").trim().toLowerCase();
  const user = state.account.user || { username: "account", role: "User" };
  $("sheetPricingNote").textContent = `@${user.username} · ${formatCredit(userBalanceNum())}`;

  const map = allServicesMap();
  const allList = [...map.values()];
  const hasMappedGroup =
    Array.isArray(state.groups) &&
    state.groups.some((g) => Array.isArray(g.items) && g.items.some((it) => map.has(Number(it.id))));
  const effectiveGroups = hasMappedGroup ? state.groups : buildFallbackGroups(allList);
  const groupNames = effectiveGroups.map((g) => g.name).filter(Boolean);
  const hasFree = allList.some((s) => s.free);
  const hasPhp = allList.some((s) => s.apiSource !== "dhru" && s.apiSource !== "desktop-server");
  const hasDhru = allList.some((s) => s.apiSource === "dhru" || s.apiSource === "desktop-server");

  const favIds = getFavoriteIds();
  const favListAll = favIds.map((id) => map.get(Number(id))).filter(Boolean);
  const favTabLabel = favListAll.length ? `${t("catFavorites")} (${favListAll.length})` : t("catFavorites");

  const cats = [["all", t("catAll")], ["favorites", favTabLabel]];
  if (hasPhp && hasDhru) {
    cats.push(["check_php", t("catCheckPhp")]);
    cats.push(["server_dhru", t("catServerDhru")]);
  }
  if (hasFree) cats.push(["free", t("catFree")]);
  groupNames.forEach((gn) => {
    const short = gn.replace(/\b(Checker|Status|Services?)\b/gi, "").trim() || gn;
    cats.push([gn, short]);
  });

  if (!cats.some(([id]) => id === state.catFilter)) state.catFilter = "all";

  const tabsEl = $("catTabs");
  const prevScrollLeft = tabsEl ? tabsEl.scrollLeft : 0;
  tabsEl.innerHTML = cats
    .map(([id, label]) => `<button type="button" class="cat-tab${state.catFilter === id ? " on" : ""}" data-cat="${escapeHtml(id)}" role="tab" aria-selected="${state.catFilter === id ? "true" : "false"}">${escapeHtml(label)}</button>`)
    .join("");
  tabsEl.scrollLeft = prevScrollLeft;
  tabsEl.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.onclick = () => {
      state.catFilter = btn.dataset.cat;
      renderCatalog();
      const updated = [...tabsEl.querySelectorAll("[data-cat]")].find((el) => el.dataset.cat === state.catFilter);
      if (updated && typeof updated.scrollIntoView === "function") {
        updated.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      }
      requestAnimationFrame(syncCatTabsScrollNav);
    };
  });
  requestAnimationFrame(syncCatTabsScrollNav);

  const matchSearch = (s, groupLabel = "") =>
    !q || (groupLabel + " " + s.name + " " + s.delivery + " " + serviceChannelLabel(s)).toLowerCase().includes(q);

  let html = "";
  if (state.catFilter === "favorites") {
    const favFiltered = favListAll.filter((s) => matchSearch(s, s.group || ""));
    if (favFiltered.length) {
      html += `<div class="group-label">${escapeHtml(t("lblFavoriteServices"))}</div>` + favFiltered.map(row).join("");
    } else if (!q) {
      html = `<p class="muted" style="padding:22px 6px;text-align:center">${escapeHtml(t("favEmptyHint"))}</p>`;
    }
  } else if (state.catFilter === "free") {
    const freeList = allList.filter((s) => s.free && matchSearch(s));
    if (freeList.length) html += `<div class="group-label">${escapeHtml(t("lblFreeServices"))}</div>` + freeList.map(row).join("");
  } else if (state.catFilter === "check_php" || state.catFilter === "server_dhru") {
    const wantDhru = state.catFilter === "server_dhru";
    effectiveGroups.forEach((g) => {
      const list = (g.items || [])
        .map((it) => map.get(Number(it.id)))
        .filter(Boolean)
        .filter((s) => (wantDhru ? s.apiSource === "dhru" || s.apiSource === "desktop-server" : s.apiSource !== "dhru" && s.apiSource !== "desktop-server"))
        .filter((s) => matchSearch(s, g.name));
      if (!list.length) return;
      html += `<div class="group-label">${escapeHtml(g.name.toUpperCase())}</div>` + list.map(row).join("");
    });
  } else {
    effectiveGroups.forEach((g) => {
      if (state.catFilter !== "all" && state.catFilter !== g.name) return;
      const list = (g.items || [])
        .map((it) => map.get(Number(it.id)))
        .filter(Boolean)
        .filter((s) => matchSearch(s, g.name));
      if (!list.length) return;
      html += `<div class="group-label">${escapeHtml(g.name.toUpperCase())}</div>` + list.map(row).join("");
    });
  }

  if (!html && !allList.length) {
    html = catalogBgSyncInFlight
      ? `<p class="muted" style="padding:18px 4px">${escapeHtml(t("catalogSyncing"))}</p>`
      : `<div style="padding:18px 4px;display:grid;gap:10px"><button type="button" class="ghost" id="retryCatalogSyncBtn">${escapeHtml(t("catalogSyncNow"))}</button></div>`;
  }

  $("catalog").innerHTML = html || `<p class="muted" style="padding:18px 4px">${escapeHtml(t("catalogNoMatch"))}</p>`;

  const retryBtn = $("retryCatalogSyncBtn");
  if (retryBtn) {
    retryBtn.onclick = async () => {
      retryBtn.disabled = true;
      retryBtn.textContent = t("catalogSyncingBtn");
      const ok = await syncUserProfileAndServices({ force: true }).catch(() => false);
      if (ok) paintHome();
      renderCatalog();
    };
  }

  $("catalog").querySelectorAll("[data-fav-id]").forEach((starBtn) => {
    starBtn.onclick = (e) => {
      e.stopPropagation();
      toggleFavoriteService(Number(starBtn.dataset.favId));
    };
  });

  $("catalog").querySelectorAll("[data-id]").forEach((btn) => {
    const selectRow = () => {
      state.serviceId = Number(btn.dataset.id);
      cacheAccountCatalogSnapshot();
      save();
      $("sheet").classList.remove("on");
      paintHome();
    };
    btn.onclick = selectRow;
    btn.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectRow();
      }
    };
  });
}

function row(s) {
  const sel = Number(s.id) === Number(state.serviceId);
  const fav = isFavoriteService(s.id);
  const priceTxt = formatPrice(s.price);
  const isDhru = s.apiSource === "dhru" || s.apiSource === "desktop-server";
  const tagTxt = isDhru ? (s.serviceType === "REMOTE" ? t("svcRemoteDhru") : t("svcServerDhru")) : t("svcCheckPhp");
  return `<div class="row${sel ? " sel beam-card" : ""}" role="button" tabindex="0" data-id="${s.id}">
    <span class="ico brand-ico sm"><img class="brand-logo-img" src="${circularBrandSrc()}" ${BRAND_ONERROR} alt=""></span>
    <span style="min-width:0"><strong class="row-title">${escapeHtml(s.name)}</strong><small class="row-meta"><span class="api-badge ${isDhru ? "dhru" : "php"}">${escapeHtml(tagTxt)}</span> · ${escapeHtml(localizeDelivery(s.delivery) || t("svcDeliveryInstant"))}</small></span>
    <span class="row-right">
      <button type="button" class="fav-star-btn${fav ? " on" : ""}" data-fav-id="${s.id}" aria-label="${escapeHtml(t(fav ? "favRemoveAria" : "favAddAria"))}" title="${escapeHtml(t(fav ? "favRemoveAria" : "favAddAria"))}">${fav ? ICONS.starFilled : ICONS.starOutline}</button>
      <span class="price${s.free ? " free" : " paid"}">${priceTxt}</span>
      <span class="radio">${sel ? ICONS.check : ""}</span>
    </span>
  </div>`;
}

/* ---------------- Result View & Live Polling ---------------- */
function relativeTime(ts) {
  const diff = Math.max(0, Math.floor((Date.now() - Number(ts || Date.now())) / 1000));
  if (diff < 60) return t("timeJustNow");
  if (diff < 3600) return t("timeMinAgo", { m: Math.floor(diff / 60) });
  if (diff < 86400) return t("timeHourAgo", { h: Math.floor(diff / 3600) });
  return new Date(ts).toLocaleDateString(state.lang === "vi" ? "vi-VN" : state.lang === "th" ? "th-TH" : "en-US");
}

function isOrderTerminal(h) {
  if (!h) return true;
  if (String(h.report || "").trim()) return true;
  const st = String(h.orderStatus || "").toLowerCase();
  return /reject|cancel|refund|fail|error|success|complete|done/.test(st);
}

function isOrderPending(h) {
  return Boolean(h && h.orderId && !isOrderTerminal(h));
}

let bgOrderMonitorTimer = 0;
let bgOrderMonitorBusy = false;

function schedulePendingOrdersMonitor(delayMs = 5000) {
  clearTimeout(bgOrderMonitorTimer);
  bgOrderMonitorTimer = 0;
  if (!state.account.token) return;
  const pending = state.history.filter(isOrderPending);
  if (!pending.length) return;
  bgOrderMonitorTimer = setTimeout(() => {
    runPendingOrderPollCycle().catch(() => null);
  }, Math.max(1500, delayMs));
}

async function runPendingOrderPollCycle() {
  if (!state.account.token || bgOrderMonitorBusy) return;
  const pending = state.history.filter(isOrderPending);
  if (!pending.length) return;

  bgOrderMonitorBusy = true;
  try {
    const batch = pending.slice(0, 4);
    for (const item of batch) {
      if (!state.account.token) break;
      await pollLiveOrder(item, { silent: true, fromMonitor: true });
    }
    if (state.history.some(isOrderPending)) {
      await syncOrders(true);
    }
  } finally {
    bgOrderMonitorBusy = false;
  }

  const remaining = state.history.filter(isOrderPending);
  if (remaining.length) {
    const newestAt = Math.max(...remaining.map((x) => Number(x.at || 0)));
    const ageMs = Date.now() - newestAt;
    const nextDelay = ageMs < 180000 ? 5000 : ageMs < 900000 ? 12000 : 25000;
    schedulePendingOrdersMonitor(nextDelay);
  }
}

function scheduleAutoPoll(h, attempt = 0) {
  if (state.pollTimer) clearTimeout(state.pollTimer);
  if (!h || isOrderTerminal(h) || !h.orderId || !state.account.token) return;
  schedulePendingOrdersMonitor(attempt === 0 ? 3500 : 5000);
}

function renderResultView(h) {
  const map = allServicesMap();
  const svc = map.get(Number(h.serviceId)) || { name: h.service, price: h.price || 0, id: h.serviceId };
  const hasReport = !!String(h.report || "").trim();
  const isManualParse = !hasReport && !h.orderId;
  const shareBtn = $("shareResultBtn");
  if (shareBtn) shareBtn.hidden = !hasReport;
  if (isManualParse) {
    $("resultServicePill").innerHTML = `<span class="chip-brand-dot"><img src="${circularBrandSrc()}" ${BRAND_ONERROR} alt=""></span> <span class="chip-text">${escapeHtml(t("parseTitle").toUpperCase())}</span>`;
    ["resultHero", "resultTxnStrip", "resultVerdict", "resultBody", "resultActions"].forEach((id) => {
      const el = $(id);
      if (el) {
        el.hidden = true;
        el.innerHTML = "";
      }
    });
    $("handoffPanel").hidden = false;
    return;
  }
  ["resultHero", "resultTxnStrip", "resultBody", "resultActions"].forEach((id) => {
    const el = $(id);
    if (el) el.hidden = false;
  });

  const analysis = analyzeLocalizedIdentifier(h.identifier);
  const parsed = hasReport
    ? parseReport(h.report, {
        service: h.service,
        identifier: h.identifier,
        deviceImageUrl: h.deviceImageUrl || "",
      })
    : null;

  $("resultServicePill").innerHTML = `<span class="chip-brand-dot"><img src="${circularBrandSrc()}" ${BRAND_ONERROR} alt=""></span> <span class="chip-text">${escapeHtml((h.service || t("stepReport")).toUpperCase())}</span>`;

  const shownId = state.resultMasked ? maskTail(h.identifier) : h.identifier;
  const idLabel = analysis.kind === "imei" ? "IMEI" : "ID";
  const heroTitle = parsed ? parsed.deviceTitle : svc.name;
  const heroModelCode = parsed && parsed.modelCode ? `${parsed.modelCode} · ` : "";
  const verdictTone = parsed ? parsed.verdict.tone : hasReport ? "info" : "default";
  const auraColor = parsed
    ? verdictTone === "clear"
      ? "rgba(61, 222, 138, 0.45)"
      : verdictTone === "alert"
        ? "rgba(255, 107, 114, 0.45)"
        : verdictTone === "caution"
          ? "rgba(255, 177, 90, 0.45)"
          : "rgba(76, 195, 255, 0.45)"
    : "rgba(255, 112, 56, 0.35)";

  const pipHtml =
    verdictTone === "clear"
      ? `<span class="result-status-pip good">${ICONS.check}</span>`
      : verdictTone === "alert"
        ? `<span class="result-status-pip bad">${ICONS.alert}</span>`
        : verdictTone === "caution"
          ? `<span class="result-status-pip warn">${ICONS.alert}</span>`
          : hasReport
            ? `<span class="result-status-pip info">${ICONS.spark}</span>`
            : `<span class="result-status-pip pending">${ICONS.clock}</span>`;

  const deviceRender =
    parsed && parsed.imageUrl
      ? `<div class="result-photo-wrap"><img class="device-cds-img" src="${escapeHtml(parsed.imageUrl)}" alt="${escapeHtml(heroTitle)}">${pipHtml}</div>`
      : `<div class="result-brand-medallion tone-${verdictTone}"><img class="result-brand-img" src="${circularBrandSrc()}" ${BRAND_ONERROR} alt="GsmUnlock247">${pipHtml}</div>`;

  $("resultHero").innerHTML = `
    <div class="result-hero">
      <div class="device-stage">
        <div class="device-aura" style="background:${auraColor}"></div>
        ${deviceRender}
      </div>
      <h2 class="result-title">${escapeHtml(heroTitle)}</h2>
      <div class="result-sub">
        <span>${escapeHtml(heroModelCode)}${idLabel}</span>
        <button type="button" class="id-chip-btn" id="toggleResId">${escapeHtml(shownId)}</button>
        <button type="button" class="id-chip-btn" id="copyResId">${escapeHtml(t("btnCopy"))}</button>
      </div>
      <p class="muted" style="margin:3px 0 0;font-size:11px">${escapeHtml(h.createdAtText || relativeTime(h.at))}${h.sample ? escapeHtml(t("samplePreview")) : ""}</p>
    </div>`;

  // Live transaction & remaining credit strip
  const chargedVal = h.price !== undefined && h.price !== null ? Number(h.price) : Number(svc.price || 0);
  const chargedLabel = chargedVal > 0 ? "-" + formatPrice(chargedVal) : t("costFree");
  const balLabel = formatCredit(userBalanceNum());
  $("resultTxnStrip").innerHTML = `
    <div class="txn-strip">
      <div class="txn-col"><small>${escapeHtml(t("resOrder"))}</small><b>${h.orderId ? "#" + escapeHtml(h.orderId) : escapeHtml(t("resLocal"))}</b></div>
      <div class="txn-col"><small>${escapeHtml(t("resDeducted"))}</small><b style="color:${chargedVal > 0 ? "var(--orange)" : "var(--green)"}">${chargedLabel}</b></div>
      <div class="txn-col"><small>${escapeHtml(t("resStatus"))}</small><b>${escapeHtml(localizeStatus(h.orderStatus) || (hasReport ? t("resCompleted") : t("resProcessing")))}</b></div>
      <div class="txn-col" style="text-align:right"><small>${escapeHtml(t("resCreditLeft"))}</small><b style="color:var(--green)">${balLabel}</b></div>
    </div>`;

  $("toggleResId").onclick = () => {
    state.resultMasked = !state.resultMasked;
    renderResultView(h);
  };
  $("copyResId").onclick = async () => {
    try {
      await navigator.clipboard.writeText(h.identifier);
      showToast(t("toastIdCopied"));
    } catch (e) {}
  };

  const verdictEl = $("resultVerdict");
  if (verdictEl) {
    verdictEl.hidden = true;
    verdictEl.innerHTML = "";
  }

  const renderRowHtml = ({ key, value, tone = "neutral", copyable = false }) => {
    const dot =
      tone === "good"
        ? `<span class="res-badge-dot good">${ICONS.check}</span>`
        : tone === "bad"
          ? `<span class="res-badge-dot bad">${ICONS.alert}</span>`
          : tone === "warn"
            ? `<span class="res-badge-dot warn">${ICONS.alert}</span>`
            : "";
    const copyBtn = copyable
      ? `<button type="button" class="copy-mini" data-copy="${escapeHtml(value)}">${escapeHtml(t("btnCopy"))}</button>`
      : "";
    const valStr = String(value || "");
    const stacked = valStr.length > 44 || /\n/.test(valStr);
    if (stacked) {
      return `<div class="res-row stacked">
        <div class="res-row-head">
          <span class="res-k">${escapeHtml(key)}</span>
          <span class="res-row-badges">${copyBtn}${dot}</span>
        </div>
        <div class="res-v stacked-val ${tone}">${escapeHtml(valStr)}</div>
      </div>`;
    }
    return `<div class="res-row">
      <span class="res-k">${escapeHtml(key)}</span>
      <span class="res-v ${tone}">${copyBtn}${escapeHtml(valStr)}${dot}</span>
    </div>`;
  };

  if (parsed && parsed.ok) {
    // Render fields strictly in the exact order returned by the API.
    const seenPairs = new Set();
    const mergedItems = [];
    for (const item of parsed.fields || []) {
      const k = String(item.key || "").trim().toLowerCase();
      const v = String(item.value || "").trim().toLowerCase();
      if (!k) continue;
      const sig = `${k}\u0000${v}`;
      if (k !== "detail" && k !== "note" && seenPairs.has(sig)) continue;
      seenPairs.add(sig);
      mergedItems.push(item);
    }

    $("resultBody").innerHTML = mergedItems.length
      ? `<div class="result-group-card">${mergedItems.map(renderRowHtml).join("")}</div>`
      : "";

    $("resultBody").querySelectorAll("[data-copy]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy);
          showToast(t("toastCopiedVal", { val: btn.dataset.copy }));
        } catch (e) {}
      };
    });

    $("resultActions").innerHTML = `
      <div class="result-actions">
        <button type="button" class="ghost" id="savePngBtn">${ICONS.download}<span>${escapeHtml(t("resSavePng"))}</span></button>
        <button type="button" class="ghost" id="copySummaryBtn">${ICONS.copy}<span>${escapeHtml(t("resCopyReport"))}</span></button>
      </div>
      <div class="result-actions" style="margin-top:6px">
        <button type="button" class="ghost" id="toggleDrawerBtn">${ICONS.edit}<span>${escapeHtml(state.showRawDrawer ? t("resHideRaw") : t("resRawText"))}</span></button>
        <button type="button" class="ghost" id="recheckBtn">${ICONS.refresh}<span>${escapeHtml(t("resNewOrder"))}</span></button>
      </div>`;

    $("savePngBtn").onclick = async () => {
      try {
        const dataUrl = exportResultCardPng(h, parsed, { masked: state.resultMasked });
        const resp = await fetch(dataUrl);
        const blob = await resp.blob();
        await shareOrDownloadBlob({
          blob,
          fileName: `gsm247-${h.identifier.slice(-4) || "report"}.png`,
          title: parsed.deviceTitle || h.service || "GsmUnlock247 Report",
          text: `${parsed.deviceTitle || h.service} (${maskTail(h.identifier)})`,
          toastKey: "toastSavedPng",
        });
      } catch (e) {}
    };
    $("copySummaryBtn").onclick = async () => {
      const summaryText = [
        `${parsed.deviceTitle} (${h.identifier})`,
        `Verdict: ${parsed.verdict.title}`,
        parsed.summary,
        "",
        ...parsed.fields.map((f) => `${f.key}: ${f.value}`),
      ].join("\n");
      try {
        await navigator.clipboard.writeText(summaryText);
        showToast(t("toastReportCopied"));
      } catch (e) {}
    };
    $("toggleDrawerBtn").onclick = () => {
      state.showRawDrawer = !state.showRawDrawer;
      $("handoffPanel").hidden = !state.showRawDrawer;
      $("toggleDrawerBtn").innerHTML = `${ICONS.edit}<span>${escapeHtml(state.showRawDrawer ? t("resHideRaw") : t("resRawText"))}</span>`;
    };
    $("recheckBtn").onclick = () => show("home");
    $("handoffPanel").hidden = !state.showRawDrawer;
  } else {
    const isRejected = /reject|cancel|refund|fail/i.test(String(h.orderStatus || ""));
    if (verdictEl) {
      if (!hasReport && !isRejected && h.orderId) {
        verdictEl.hidden = false;
        verdictEl.innerHTML = `
          <div class="pending-live-card">
            <span class="pulse-dot pending-live-dot" aria-hidden="true"></span>
            <div class="pending-live-copy">
              <strong>${escapeHtml(t("resPendingLiveTitle"))}</strong>
              <small>${escapeHtml(t("resPendingLiveDesc", { id: h.orderId }))}</small>
            </div>
          </div>`;
      } else {
        verdictEl.hidden = true;
        verdictEl.innerHTML = "";
      }
    }
    if (hasReport) {
      $("resultBody").innerHTML = `<div class="result-group-card"><pre class="res-raw-block">${escapeHtml(h.report)}</pre></div>`;
      $("resultActions").innerHTML = `
        <div class="result-actions">
          <button type="button" class="ghost" id="toggleDrawerBtn">${ICONS.edit}<span>${escapeHtml(state.showRawDrawer ? t("resHideRaw") : t("resRawText"))}</span></button>
          <button type="button" class="ghost" id="recheckBtn">${ICONS.back}<span>${escapeHtml(t("resBackHome"))}</span></button>
        </div>`;
      $("toggleDrawerBtn").onclick = () => {
        state.showRawDrawer = !state.showRawDrawer;
        $("handoffPanel").hidden = !state.showRawDrawer;
        $("toggleDrawerBtn").innerHTML = `${ICONS.edit}<span>${escapeHtml(state.showRawDrawer ? t("resHideRaw") : t("resRawText"))}</span>`;
      };
      $("recheckBtn").onclick = () => show("home");
    } else {
      const preRows = [
        {
          key: h.orderId ? `${t("resOrder")} #${h.orderId}` : t("stepReport"),
          value: isRejected
            ? t("resRejectedRefunded", { status: localizeStatus(h.orderStatus) || t("statusRejected") })
            : h.orderId
              ? t("resCheckReport", { status: localizeStatus(h.orderStatus) || t("statusInProcess") })
              : t("resWaitReport"),
          tone: isRejected ? "bad" : "neutral",
        },
      ];
      if (analysis.kind === "imei" || analysis.kind === "serial") {
        preRows.push({ key: t("resFormat"), value: analysis.kind === "imei" ? t("resFormat15") : t("resFormatSerial"), tone: "neutral" });
        preRows.push({ key: t("resChecksum"), value: analysis.valid ? t("resPassed") : t("resUnverified"), tone: analysis.valid ? "good" : "warn" });
      }
      if (analysis.tac) preRows.push({ key: t("resTacPrefix"), value: analysis.tac, tone: "neutral" });
      if (analysis.rbiLabel) preRows.push({ key: t("resRegistry"), value: analysis.rbiLabel, tone: "neutral" });

      $("resultBody").innerHTML = `<div class="result-group-card">${preRows.map(renderRowHtml).join("")}</div>`;

      $("resultActions").innerHTML = h.orderId
        ? `<div class="result-actions">
            <button type="button" class="ghost" id="pollInlineBtn">${ICONS.refresh}<span>${escapeHtml(t("resRefreshStatus"))}</span></button>
            <button type="button" class="ghost" id="recheckBtn">${ICONS.back}<span>${escapeHtml(t("resBackHome"))}</span></button>
          </div>`
        : `<div class="result-actions">
            <button type="button" class="ghost" id="recheckBtn" style="grid-column:1 / -1">${ICONS.back}<span>${escapeHtml(t("resBackHome"))}</span></button>
          </div>`;
      if ($("pollInlineBtn")) $("pollInlineBtn").onclick = () => pollLiveOrder(h);
      $("recheckBtn").onclick = () => show("home");
    }
    $("handoffPanel").hidden = !state.showRawDrawer;
  }
}

function showHandoff(h) {
  state.handoff = h;
  const hasRep = !!String(h.report || "").trim();
  state.showRawDrawer = !hasRep && !h.orderId;
  $("pasteBox").value = h.report || "";
  $("handTitle").textContent = hasRep ? t("rawTitle") : h.orderId ? t("rawWaitTitle") : t("parseTitle");
  $("handCopy").textContent = hasRep ? t("rawSubEdit") : h.orderId ? t("rawSubPoll") : t("parseSub");
  if ($("sampleStrip")) $("sampleStrip").hidden = Boolean(h.orderId || hasRep);
  renderSamplePills();
  renderResultView(h);
  show("handoff");
  if (!hasRep && h.orderId) scheduleAutoPoll(h, 0);
}

function renderSamplePills() {
  $("samplePills").innerHTML = Object.entries(SAMPLES)
    .map(([key, s]) => `<button type="button" class="sample-pill" data-sample="${key}">${escapeHtml(s.label)}</button>`)
    .join("");
  $("samplePills").querySelectorAll("[data-sample]").forEach((btn) => {
    btn.onclick = () => {
      const sample = SAMPLES[btn.dataset.sample];
      if (!sample || !state.handoff) return;
      const h = state.history.find((x) => x.id === state.handoff.id) || state.handoff;
      h.service = sample.service;
      h.identifier = sample.identifier;
      h.report = sample.raw;
      h.status = "saved";
      h.sample = true;
      h.at = Date.now();
      if (!state.history.includes(h)) state.history.unshift(h);
      state.handoff = h;
      state.showRawDrawer = false;
      save();
      showHandoff(h);
      showToast(t("toastLoadedSample"));
    };
  });
}

async function pollLiveOrder(h, opts = {}) {
  if (!state.account.token || !h.orderId) return;
  const wasTerminal = isOrderTerminal(h);
  try {
    if (!opts.silent) showToast(t("toastPollingOrder", { id: h.orderId }));
    const { data } = await ApiClient.pollOrder(state.account.serverBase, {
      token: state.account.token,
      orderId: h.orderId,
      apiSource: h.apiSource || "",
      username: (state.account.user && state.account.user.username) || "",
      apiKey: effectivePhpKey(),
      dhruKey: effectiveDhruKey(),
    });
    if (!data.ok) {
      if (!opts.silent) showToast(data.error || t("toastPollFail"));
      return;
    }
    if (data.user) {
      state.account.user = data.user;
    }
    if (data.price !== null && data.price !== undefined) h.price = data.price;
    h.orderStatus = data.status;
    if (data.rawReport) {
      h.report = data.rawReport;
      h.status = "saved";
      h.sample = false;
    }

    const nowTerminal = isOrderTerminal(h);
    const liveMatch = state.liveOrders.find((o) => Number(o.orderId) === Number(h.orderId));
    if (liveMatch) {
      liveMatch.status = h.orderStatus;
      if (h.report) {
        liveMatch.rawReport = h.report;
        liveMatch.parsed = parseReport(h.report, { service: h.service, identifier: h.identifier });
      }
    }

    save();
    if ($("home").classList.contains("on")) paintHome();
    if ($("history").classList.contains("on")) paintHistory();
    if ($("settings").classList.contains("on")) paintSettings();

    const viewingThis = $("handoff").classList.contains("on") && state.handoff && Number(state.handoff.orderId) === Number(h.orderId);
    if (!wasTerminal && nowTerminal) {
      if (viewingThis) {
        showHandoff(h);
        showToast(t("toastLiveReceived"));
      } else {
        notifyCompletedOrder(h);
      }
    } else if (viewingThis) {
      renderResultView(h);
      if (!opts.silent) showToast(t("toastPollStatus", { status: data.status }));
    }
  } catch (e) {
    if (!opts.silent) showToast(t("toastPollNetErr"));
  }
}

/* ---------------- Orders & History ---------------- */
async function syncOrders(silent = false) {
  if (!state.account.token) return;
  const syncBtn = $("syncOrdersBtn");
  if (syncBtn) syncBtn.classList.add("spinning");
  try {
    const [ordResp, meResp] = await Promise.all([
      ApiClient.orders(state.account.serverBase, state.account.token),
      ApiClient.me(state.account.serverBase, state.account.token).catch(() => null),
    ]);
    if (isAuthInvalidResponse(meResp) || isAuthInvalidResponse(ordResp)) {
      await forceSessionLogout((meResp?.data?.code || ordResp?.data?.code), (meResp?.data?.message || ordResp?.data?.message));
      return;
    }
    if (meResp && meResp.data && meResp.data.success && meResp.data.user) {
      state.account.user = meResp.data.user;
    }
    const data = ordResp && ordResp.data;
    if (data && data.success && Array.isArray(data.orders)) {
      state.liveOrders = data.orders;
      const newlyCompleted = [];
      for (const localItem of state.history) {
        if (!isOrderPending(localItem)) continue;
        const remote = data.orders.find((o) => Number(o.orderId) === Number(localItem.orderId));
        if (!remote) continue;
        localItem.orderStatus = remote.status;
        if (remote.rawReport) {
          localItem.report = remote.rawReport;
          localItem.status = "saved";
          localItem.sample = false;
        }
        if (isOrderTerminal(localItem)) {
          newlyCompleted.push(localItem);
        }
      }
      save();
      if (!silent) showToast(t("toastSyncedOrders", { count: data.orders.length }));
      if ($("history").classList.contains("on")) paintHistory();
      if ($("home").classList.contains("on")) paintHome();
      if ($("settings").classList.contains("on")) paintSettings();
      if (newlyCompleted.length) {
        const latest = newlyCompleted[0];
        if ($("handoff").classList.contains("on") && state.handoff && Number(state.handoff.orderId) === Number(latest.orderId)) {
          showHandoff(latest);
        } else {
          notifyCompletedOrder(latest);
        }
      }
    }
  } catch (e) {
    if (!silent) showToast(t("toastSyncOrdersFail"));
  } finally {
    if (syncBtn) syncBtn.classList.remove("spinning");
  }
}

function paintHistory() {
  const isSavedTab = state.tab === "saved";
  $("tabLiveOrders").classList.toggle("on", !isSavedTab);
  $("tabLocalSaved").classList.toggle("on", isSavedTab);
  $("histSeg").classList.toggle("right", isSavedTab);

  const sourceList = isSavedTab
    ? state.history
    : state.liveOrders.map((o) => ({
        id: "order-" + o.orderId,
        orderId: o.orderId,
        service: o.service,
        identifier: o.identifier,
        price: o.price,
        orderStatus: o.status,
        report: o.rawReport,
        parsed: o.parsed,
        createdAtText: o.createdAt,
        at: Date.now(),
        isLive: true,
      }));

  $("histSearchWrap").hidden = sourceList.length === 0;
  const q = (state.histSearch || "").trim().toLowerCase();
  const qNoHash = q.replace(/^#/, "");
  const rows = sourceList.filter(
    (h) => !q || `${h.service} ${h.identifier} ${h.orderId || ""} ${h.report || ""}`.toLowerCase().includes(qNoHash)
  );

  if (!rows.length) {
    $("histList").innerHTML = isSavedTab
      ? `<div class="empty"><div class="empty-orb">${makeMark(42)}</div><h3>${escapeHtml(t("emptySavedTitle"))}</h3><p>${escapeHtml(t("emptySavedCopy"))}</p></div>`
      : `<div class="empty"><div class="empty-orb">${ICONS.clock}</div><h3>${escapeHtml(t("emptyLiveTitle"))}</h3><p>${escapeHtml(t("emptyLiveCopy"))}</p></div>`;
    return;
  }

  $("histList").innerHTML = rows
    .map((h) => {
      const parsed = h.parsed || (h.report ? parseReport(h.report, { service: h.service, identifier: h.identifier }) : null);
      const title = parsed && parsed.ok ? parsed.deviceTitle : h.service;
      const stLower = String(h.orderStatus || "").toLowerCase();
      let badgeHtml = `<span style="color:var(--blue);font-weight:700;font-size:12px">${escapeHtml(t("badgeSaved"))}</span>`;
      if (parsed && parsed.ok) {
        if (parsed.verdict.tone === "clear") badgeHtml = `<span style="color:var(--green);font-weight:700;font-size:12px">${escapeHtml(t("badgeClear"))}</span>`;
        else if (parsed.verdict.tone === "alert") badgeHtml = `<span style="color:var(--red);font-weight:700;font-size:12px">${escapeHtml(t("badgeAlert"))}</span>`;
      } else if (/reject|cancel|fail/.test(stLower)) {
        badgeHtml = `<span style="color:var(--red);font-weight:700;font-size:12px">${escapeHtml(localizeStatus(h.orderStatus))}</span>`;
      } else if (h.orderId && !h.report) {
        badgeHtml = `<span class="muted">${escapeHtml(localizeStatus(h.orderStatus) || t("statusInProcess"))}</span>`;
      }

      const priceVal = Number(h.price || 0);
      const subBits = [
        h.orderId ? `#${h.orderId}` : "",
        maskTail(h.identifier),
        priceVal > 0 ? `-${formatPrice(priceVal)}` : t("costFree"),
      ].filter(Boolean);

      const tone = parsed && parsed.verdict.tone === "alert" ? "pink" : priceVal <= 0 ? "green" : "blue";
      return `<div class="hist-item-wrap">
        <button class="list-card" data-hid="${escapeHtml(h.id)}" style="${isSavedTab ? "" : "padding-right:12px"}">
          <span class="ico brand-ico sm hist-ico ${tone}"><img class="brand-logo-img" src="${circularBrandSrc()}" ${BRAND_ONERROR} alt=""></span>
          <span style="min-width:0"><small class="muted" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text);font-weight:600">${escapeHtml(subBits.join(" · "))}</small></span>
          ${badgeHtml}
        </button>
        ${isSavedTab ? `<button type="button" class="hist-del" data-del="${escapeHtml(h.id)}" aria-label="${escapeHtml(t("closeAria"))}">${ICONS.close}</button>` : ""}
      </div>`;
    })
    .join("");

  $("histList")
    .querySelectorAll("[data-hid]")
    .forEach((btn) => {
      btn.onclick = () => {
        const hit = rows.find((x) => x.id === btn.dataset.hid);
        if (!hit) return;
        setPrimaryDeviceValue(hit.identifier || "");
        showHandoff(hit);
      };
    });

  $("histList")
    .querySelectorAll("[data-del]")
    .forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        state.history = state.history.filter((x) => x.id !== btn.dataset.del);
        save();
        paintHistory();
        paintHome();
      };
    });
}

/* ---------------- Settings ---------------- */
function paintSettings() {
  const user = state.account.user;
  if (state.account.token && user) {
    $("accIco").classList.remove("blue");
    $("accIco").classList.add("green");
    $("accTitle").textContent = user.username;
    $("accSub").textContent = t("setSignedInSub", {
      role: localizeRole(user.role || "User"),
      host: state.account.serverBase.replace(/^https?:\/\//, ""),
    });
    $("accBadge").textContent = formatCredit(userBalanceNum());
    $("accBadge").className = "price free";
  } else {
    $("accIco").classList.remove("green");
    $("accIco").classList.add("blue");
    $("accTitle").textContent = t("setNotSignedIn");
    $("accSub").textContent = t("setTapSignIn");
    $("accBadge").textContent = t("setSignInBadge");
    $("accBadge").className = "price";
  }
  paintAllUserAvatars();

  if ($("installAppCard")) $("installAppCard").hidden = isNativeAppRuntime();
  if ($("installCardSub")) $("installCardSub").textContent = t(getDeferredInstallPrompt() ? "setInstantAppSubReady" : "setInstantAppSubDefault");

  if ($("setLangList") && I18n) {
    const langModes = [
      ["en", "English", t("langEnSub")],
      ["vi", t("langViTitle"), t("langViSub")],
      ["th", t("langThTitle"), t("langThSub")],
    ];
    $("setLangList").innerHTML = langModes
      .map(
        ([code, name, blurb]) => `
      <button class="list-card" data-lang-card="${code}">
        <span class="ico sm lang-set-ico">${I18n.flagBadge(code, 22)}</span>
        <span><strong>${escapeHtml(name)}</strong><br><small class="muted">${escapeHtml(blurb)}</small></span>
        <span class="radio" style="${state.lang === code ? "border-color:var(--blue);background:var(--blue);color:#07070c" : ""}">${state.lang === code ? ICONS.check : ""}</span>
      </button>`
      )
      .join("");
    $("setLangList")
      .querySelectorAll("[data-lang-card]")
      .forEach((btn) => {
        btn.onclick = () => setLanguage(btn.dataset.langCard);
      });
  }

  const modes = [
    ["system", t("themeSystemTitle"), t("themeSystemSub")],
    ["light", t("themeLightTitle"), t("themeLightSub")],
    ["dark", t("themeDarkTitle"), t("themeDarkSub")],
  ];
  $("themeList").innerHTML = modes
    .map(
      ([id, name, blurb]) => `
    <button class="list-card" data-theme="${id}">
      <span class="ico sm blue">${id === "light" ? ICONS.sun : id === "dark" ? ICONS.moon : ICONS.system}</span>
      <span><strong>${escapeHtml(name)}</strong><br><small class="muted">${escapeHtml(blurb)}</small></span>
      <span class="radio" style="${state.theme === id ? "border-color:var(--blue);background:var(--blue);color:#07070c" : ""}">${state.theme === id ? ICONS.check : ""}</span>
    </button>`
    )
    .join("");
  $("themeList")
    .querySelectorAll("[data-theme]")
    .forEach((btn) => {
      btn.onclick = () => {
        applyTheme(btn.dataset.theme);
        save();
        paintSettings();
      };
    });

  const bioMeta = Biometric && typeof Biometric.getMeta === "function" ? Biometric.getMeta() : null;
  if ($("faceIdSwitch")) {
    $("faceIdSwitch").classList.toggle("on", Boolean(bioMeta && bioMeta.enabled));
  }
  if ($("faceIdSetSub")) {
    $("faceIdSetSub").textContent =
      bioMeta && bioMeta.enabled
        ? t("setFaceIdSubLinked", { user: bioMeta.username || "account" })
        : t("setFaceIdSubDefault");
  }

  $("privacySwitch").classList.toggle("on", state.privacy);
  const n = state.history.length;
  $("histCount").textContent =
    n === 1 ? t("setClearCountOne") : n > 1 ? t("setClearCountMany", { count: n }) : t("setClearCountZero");
}

/* ---------------- Check Execution (Live Price Guard + Credit Deduction) ---------------- */
let lastBulkResults = [];

function classifyBulkValueTone(key, val, rowTone) {
  const tNorm = String(rowTone || "").toLowerCase();
  if (tNorm === "good" || tNorm === "ok" || tNorm === "clear") return "good";
  if (tNorm === "bad" || tNorm === "alert" || tNorm === "danger") return "bad";
  if (tNorm === "warn" || tNorm === "warning") return "warn";
  const k = String(key || "").toLowerCase();
  const v = String(val || "").trim().toLowerCase();
  if (/^(off|clean|unlocked|clear|no|valid|passed|none|disabled)$/.test(v)) return "good";
  if (/^(on|locked|lost|stolen|blacklisted|barred|blocked|failed|rejected)$/.test(v)) {
    if (k.includes("warranty") || k.includes("applecare")) return "good";
    return "bad";
  }
  if (/\b(clean|unlocked|find my.*off|fmi.*off)\b/.test(v)) return "good";
  if (/\b(lost|stolen|blacklisted|locked|find my.*on|fmi.*on)\b/.test(v)) return "bad";
  return "";
}

function buildBulkReportPayload(rawReport, svcName, idVal) {
  const raw = String(rawReport || "").trim();
  if (!raw) return { text: "", html: "", tone: "" };
  try {
    const parsed = parseReport(raw, { service: svcName, identifier: idVal });
    if (parsed && parsed.ok && Array.isArray(parsed.sections) && parsed.sections.length) {
      const lines = [];
      const htmlLines = [];
      parsed.sections.forEach((sec) => {
        (sec.items || sec.rows || []).forEach((row) => {
          const k = String(row.key || row.k || "").trim();
          const v = String(row.value || row.v || "").trim();
          if (!k && !v) return;
          lines.push(k && v ? `${k}: ${v}` : v);
          const vTone = classifyBulkValueTone(k, v, row.tone);
          if (k && v) {
            htmlLines.push(
              `<div class="bulk-kv-line"><span class="bulk-kv-k">${escapeHtml(k)}</span><span class="bulk-kv-v ${vTone}">${escapeHtml(v)}</span></div>`
            );
          } else {
            htmlLines.push(`<div class="bulk-kv-line"><span class="bulk-kv-v ${vTone}">${escapeHtml(v)}</span></div>`);
          }
        });
      });
      if (lines.length) {
        return {
          text: lines.join("\n"),
          html: htmlLines.join(""),
          tone: (parsed.verdict && parsed.verdict.tone) || "",
        };
      }
    }
  } catch (e) {}
  const cleanText = raw
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text: cleanText, html: escapeHtml(cleanText), tone: "" };
}

function openBulkResultModal(results, svc) {
  lastBulkResults = results;
  const okCount = results.filter((r) => r.ok).length;
  const failCount = results.length - okCount;
  if ($("bulkModalKicker")) $("bulkModalKicker").innerHTML = `<b>◆</b> ${escapeHtml(t("bulkModalKicker"))}`;
  if ($("bulkResultTitle")) $("bulkResultTitle").textContent = `${t("bulkResultTitle")} · ${svc.name || ""}`;
  if ($("bulkResultStats")) {
    $("bulkResultStats").textContent = t("bulkResultStats", {
      ok: okCount,
      fail: failCount,
      total: results.length,
    });
  }
  if ($("bulkCopyBtn")) $("bulkCopyBtn").textContent = t("bulkCopyBtn");
  if ($("bulkViewOrdersBtn")) $("bulkViewOrdersBtn").textContent = t("bulkViewOrdersBtn");
  const listEl = $("bulkResultList");
  if (listEl) {
    listEl.innerHTML = results
      .map((r) => {
        const cls = r.ok ? "ok" : "err";
        const label = r.ok ? (r.statusText || "OK") : (r.error || "Failed");
        const toneCls = !r.ok ? "tone-alert" : r.reportTone === "clear" ? "tone-clear" : r.reportTone === "alert" ? "tone-alert" : "";
        const bodyHtml = r.reportHtml
          ? `<div class="bulk-row-body">${r.reportHtml}</div>`
          : r.reportText
            ? `<div class="bulk-row-body">${escapeHtml(r.reportText)}</div>`
            : !r.ok && r.error
              ? `<div class="bulk-row-body" style="color:var(--red)">${escapeHtml(r.error)}</div>`
              : "";
        return `<div class="bulk-result-row ${toneCls}"><div class="bulk-row-head"><span class="bulk-id">${escapeHtml(r.id)}</span><span class="bulk-st ${cls}">${escapeHtml(label)}</span></div>${bodyHtml}</div>`;
      })
      .join("");
  }
  if ($("bulkResultModal")) $("bulkResultModal").classList.add("on");
}

async function runBulkCheck(svc, collected) {
  const items = parseBulkIdentifiers(state.bulkIdentifiersText);
  if (!items.length) {
    setBanner(t("bulkEmptyErr"));
    return;
  }
  const totalCost = items.length * Number(svc.price || 0);
  const spendable = spendableBalanceNum();
  if (totalCost > 0 && spendable + 0.00001 < totalCost) {
    setBanner(t("bannerInsufficient", { price: formatPrice(totalCost), bal: formatCredit(spendable) }));
    return;
  }

  setBanner("");
  state.checkingBusy = true;
  setCheckButtonState({ svc, priceText: formatPrice(totalCost), loading: true });

  $("checkId").textContent = `${items.length} IMEIs`;
  if ($("checkServiceName")) $("checkServiceName").textContent = svc.name || "GsmUnlock247";
  if ($("checkPricePill")) $("checkPricePill").textContent = formatPrice(totalCost);
  if ($("checkElapsed")) $("checkElapsed").textContent = "0.0s";
  $("checkKind").textContent = t("checkingKind", { price: formatPrice(totalCost) });

  const progFill = $("checkProgFill");
  const progPct = $("checkPct");
  const progLabel = $("checkProgLabel");
  const steps = $("checkSteps") ? $("checkSteps").querySelectorAll(".step") : [];
  const setBulkStep = (idx, headline, subline) => {
    if ($("checkHeadline")) $("checkHeadline").textContent = headline;
    if ($("checkSubline")) $("checkSubline").textContent = subline;
    steps.forEach((el, i) => {
      el.classList.toggle("on", i === idx);
      el.classList.toggle("done", i < idx);
    });
  };

  const startedAt = Date.now();
  const elapsedTimer = setInterval(() => {
    if ($("checkElapsed")) $("checkElapsed").textContent = `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;
  }, 120);

  setBulkStep(0, t("headValidating"), t("subValidating"));
  show("checking");
  if (particlePhone && typeof particlePhone.resize === "function") particlePhone.resize();

  const results = new Array(items.length);
  let doneCount = 0;
  let cursor = 0;
  const concurrency = Math.min(4, items.length);
  const hasSubmitCustom = Object.keys(collected.customInputs || {}).length > 0;

  const updateProg = () => {
    const pct = Math.max(8, Math.min(96, Math.round((doneCount / items.length) * 100)));
    if (progFill) progFill.style.width = `${pct}%`;
    if (progPct) progPct.textContent = `${pct}%`;
    if (progLabel) progLabel.textContent = t("bulkProgress", { done: doneCount, total: items.length });
    if (doneCount === 0) {
      setBulkStep(1, t("headPlacing", { price: formatPrice(totalCost) }), t("subPlacing"));
    }
  };
  updateProg();

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      const idVal = items[idx];
      try {
        const resp = await ApiClient.placeCheck(state.account.serverBase, {
          identifier: idVal,
          customInputs: hasSubmitCustom ? collected.customInputs : undefined,
          qnt: collected.qnt || 0,
          isRent: !!svc.isRent,
          beforeBalance: userBalanceNum(),
          serviceId: svc.id,
          phpServiceCode: svc.phpServiceCode || svc.id,
          dhruServiceId: svc.dhruServiceId || svc.id,
          desktopServiceId: svc.desktopServiceId || svc.id,
          apiSource: svc.apiSource || "",
          username: (state.account.user && state.account.user.username) || "",
          apiKey: effectivePhpKey(),
          dhruKey: effectiveDhruKey(),
          serviceName: svc.name,
          servicePrice: svc.price,
          token: state.account.token,
        });
        const apiResult = (resp && resp.data) || {};
        const ok = Boolean(resp && resp.status < 400 && apiResult.ok !== false && apiResult.success !== false);
        const orderId = apiResult.orderId || apiResult.order_id || apiResult.referenceid || apiResult.id || "";
        const rawReport = apiResult.rawReport || apiResult.result || apiResult.reply || "";
        const reportPayload = ok ? buildBulkReportPayload(rawReport, svc.name, idVal) : { text: "", html: "", tone: "" };
        const orderStatus = apiResult.status || (rawReport ? "Completed" : "In Process");
        if (ok) {
          const chargedPrice =
            apiResult.chargedPrice !== null && apiResult.chargedPrice !== undefined && Number.isFinite(Number(apiResult.chargedPrice))
              ? Number(apiResult.chargedPrice)
              : Number(svc.price || 0);
          state.history.unshift({
            id: `${Date.now()}_${idx}`,
            orderId: orderId || null,
            orderStatus,
            apiSource: apiResult.apiSource || svc.apiSource || "",
            serviceId: svc.id,
            service: svc.name,
            price: chargedPrice,
            identifier: idVal,
            status: rawReport ? "saved" : "pending",
            at: Date.now(),
            report: rawReport,
          });
        }
        results[idx] = {
          id: idVal,
          ok,
          reportText: reportPayload.text,
          reportHtml: reportPayload.html,
          reportTone: reportPayload.tone,
          statusText: orderId ? `#${orderId}${rawReport ? "" : ` · ${orderStatus}`}` : orderStatus,
          error: !ok ? localizeServerMessage(apiResult.error || apiResult.message || "Failed") : "",
        };
      } catch (err) {
        results[idx] = {
          id: idVal,
          ok: false,
          statusText: "",
          error: localizeServerMessage((err && err.message) || "Network error"),
        };
      } finally {
        doneCount++;
        updateProg();
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    if (progFill) progFill.style.width = "100%";
    if (progPct) progPct.textContent = "100%";
    setBulkStep(2, t("headBuilding"), t("subBuilding"));
    save();
    await syncUserProfileAndServices({ force: true }).catch(() => false);
    await syncOrders(true).catch(() => false);
  } finally {
    clearInterval(elapsedTimer);
    state.checkingBusy = false;
    show("home");
    paintHome();
    openBulkResultModal(results, svc);
  }
}

async function runCheck() {
  if (state.checkingBusy) return;
  if (!state.account.token) {
    showToast(t("errSignInFirst"));
    show("auth");
    return;
  }

  const svc = currentService();
  if (!svc.id) {
    setBanner(t("tapRefreshAbove"));
    return;
  }

  const collected = collectServiceInputs(svc);
  if (collected.hasDeviceField && state.inputMode === "bulk") {
    return runBulkCheck(svc, collected);
  }
  if (!collected.allFilled || collected.firstError) {
    setBanner(collected.firstError || t("bannerCompleteInputs"));
    return;
  }

  const spendable = spendableBalanceNum();
  if (svc.price > 0 && spendable + 0.00001 < svc.price) {
    setBanner(t("bannerInsufficient", { price: formatPrice(svc.price), bal: formatCredit(spendable) }));
    return;
  }
  setBanner("");

  const v = collected.primaryIdentifier || "";
  const analysis = v ? analyzeIdentifier(v) : { valid: false, kind: "", normalized: "" };
  const initialSig = inputSignature(svc, collected.fields);

  $("checkId").textContent = analysis.normalized
    ? (analysis.kind === "imei" ? "IMEI" : "ID") + " · " + analysis.normalized.slice(-4)
    : v
      ? v.slice(-8)
      : svc.name.slice(0, 18);
  if ($("checkServiceName")) $("checkServiceName").textContent = svc.name || "GsmUnlock247";
  if ($("checkPricePill")) $("checkPricePill").textContent = formatPrice(svc.price);
  if ($("checkElapsed")) $("checkElapsed").textContent = "0.0s";
  $("checkKind").textContent = t("checkingKind", { price: formatPrice(svc.price) });

  state.checkingBusy = true;
  setCheckButtonState({ svc, priceText: formatPrice(svc.price), loading: true });

  const checkStartedAt = Date.now();
  const steps = $("checkSteps").querySelectorAll(".step");
  const progFill = $("checkProgFill");
  const progPct = $("checkPct");
  const progBar = $("checkProgBar");
  const progLabel = $("checkProgLabel");
  const elapsedEl = $("checkElapsed");
  let displayPct = 4;
  let targetPct = 36;
  let ceilingPct = 42;

  const paintProgress = (pct) => {
    const rounded = Math.max(0, Math.min(100, Math.round(pct)));
    if (progFill) progFill.style.width = `${rounded}%`;
    if (progPct) progPct.textContent = `${rounded}%`;
    if (progBar) progBar.setAttribute("aria-valuenow", String(rounded));
  };
  paintProgress(displayPct);

  const progTimer = setInterval(() => {
    if (displayPct < targetPct) {
      displayPct = Math.min(targetPct, displayPct + Math.max(1.2, (targetPct - displayPct) * 0.22));
    } else if (displayPct < ceilingPct) {
      displayPct = Math.min(ceilingPct, displayPct + 0.35);
    }
    paintProgress(displayPct);
    if (elapsedEl) {
      elapsedEl.textContent = `${((Date.now() - checkStartedAt) / 1000).toFixed(1)}s`;
    }
  }, 60);

  const setStep = (idx, pct, ceiling, label, headline, subline) => {
    targetPct = pct;
    ceilingPct = ceiling;
    if (progLabel) progLabel.textContent = label;
    $("checkHeadline").textContent = headline;
    $("checkSubline").textContent = subline;
    steps.forEach((el, i) => {
      el.classList.toggle("on", i === idx);
      el.classList.toggle("done", i < idx);
    });
  };

  try {
    const syncAge = Date.now() - Number(state.lastSvcSyncAt || 0);
    const needFreshSync = !svc.id || syncAge > 45000;
    if (needFreshSync) {
      setStep(0, 36, 44, t("progSyncing"), t("headSyncing"), t("subSyncing"));
    } else {
      setStep(0, 42, 52, t("progPreparing"), t("headValidating"), t("subValidating"));
    }
    show("checking");

    const minDelay = new Promise((r) => setTimeout(r, 700));

    if (needFreshSync) {
      const softSync = await Promise.race([
        syncUserProfileAndServices({ force: true }).catch(() => false),
        new Promise((r) => setTimeout(() => r("timeout"), 3500)),
      ]);
      if (softSync === false && state.lastSyncStatus === 401) {
        state.account.token = "";
        save();
        show("auth");
        showToast(t("toastSessionExpired"));
        return;
      }
    }

    const freshSvc = allServicesMap().get(Number(svc.id)) || svc;
    if (!freshSvc || !freshSvc.id) {
      show("home");
      setBanner(t("noActiveService"));
      return;
    }

    const priceChanged = Math.abs(Number(freshSvc.price) - Number(svc.price)) > 0.00001;
    const freshSig = inputSignature(freshSvc, resolveServiceFields(freshSvc));
    if (priceChanged || freshSig !== initialSig) {
      show("home");
      setBanner(
        priceChanged
          ? t("bannerPriceUpdated", { newPrice: formatPrice(freshSvc.price), oldPrice: formatPrice(svc.price) })
          : t("bannerInputsUpdated")
      );
      return;
    }

    const beforeBalance = userBalanceNum();
    const beforeSpendable = spendableBalanceNum();
    if (freshSvc.price > 0 && beforeSpendable + 0.00001 < freshSvc.price) {
      show("home");
      setBanner(t("bannerInsufficient", { price: formatPrice(freshSvc.price), bal: formatCredit(beforeSpendable) }));
      return;
    }

    const priceTxt = formatPrice(freshSvc.price);
    $("checkKind").textContent = t("checkingKind", { price: priceTxt });
    setStep(1, 78, 92, t("progSubmitting"), t("headPlacing", { price: priceTxt }), t("subPlacing"));

    const hasSubmitCustom = Object.keys(collected.customInputs).length > 0;
    let apiResult = null;
    try {
      const resp = await ApiClient.placeCheck(state.account.serverBase, {
        identifier: v,
        customInputs: hasSubmitCustom ? collected.customInputs : undefined,
        qnt: collected.qnt || 0,
        isRent: !!freshSvc.isRent,
        beforeBalance,
        serviceId: freshSvc.id,
        phpServiceCode: freshSvc.phpServiceCode || freshSvc.id,
        dhruServiceId: freshSvc.dhruServiceId || freshSvc.id,
        desktopServiceId: freshSvc.desktopServiceId || freshSvc.id,
        apiSource: freshSvc.apiSource || "",
        username: (state.account.user && state.account.user.username) || "",
        apiKey: effectivePhpKey(),
        dhruKey: effectiveDhruKey(),
        serviceName: freshSvc.name,
        servicePrice: freshSvc.price,
        token: state.account.token,
      });
      apiResult = resp.data;
      if (resp.status === 401 || (apiResult && apiResult.requireAuth)) {
        state.account.token = "";
        save();
        show("auth");
        showToast(t("toastSessionExpired"));
        return;
      }
    } catch (e) {
      apiResult = { ok: false, error: t("errConnectService") };
    }

    setStep(2, 100, 100, t("progCompleted"), t("headBuilding"), t("subBuilding"));
    await minDelay;

    if (!apiResult || !apiResult.ok) {
      show("home");
      setBanner((apiResult && apiResult.error) || t("errOrderFailed"));
      return;
    }

    // Force progress indicator to 100% cleanly before opening receipt.
    paintProgress(100);
    await new Promise((r) => setTimeout(r, 180));

    // Update local user credit from server response after deduction
    if (apiResult.user) {
      state.account.user = apiResult.user;
    }

    try {
      if (v) await navigator.clipboard.writeText(v);
    } catch (e) {}

    const chargedPrice =
      apiResult.chargedPrice !== null && apiResult.chargedPrice !== undefined && Number.isFinite(Number(apiResult.chargedPrice))
        ? Number(apiResult.chargedPrice)
        : Number(freshSvc.price || 0);
    const chargedTxt = formatPrice(chargedPrice);
    const rawReport = apiResult.rawReport || "";
    const item = {
      id: String(Date.now()),
      orderId: apiResult.orderId || null,
      orderStatus: apiResult.status || "In Process",
      apiSource: apiResult.apiSource || freshSvc.apiSource || "",
      serviceId: freshSvc.id,
      service: freshSvc.name,
      price: chargedPrice,
      identifier: v || Object.values(collected.customInputs)[0] || freshSvc.name,
      status: rawReport ? "saved" : "pending",
      at: Date.now(),
      report: rawReport,
    };
    state.history.unshift(item);
    save();
    if (!item.report && item.orderId) {
      if (item.apiSource === "dhru") requestOrderNotificationPermissionOnce();
      schedulePendingOrdersMonitor(3500);
      showToast(
        item.apiSource === "dhru"
          ? t("toastDhruSubmitted", { id: item.orderId })
          : t("toastOrderPlaced", { id: item.orderId || "" })
      );
    } else {
      showToast(
        chargedPrice > 0
          ? t("toastOrderPlacedPaid", { id: item.orderId || "", price: chargedTxt })
          : t("toastOrderPlaced", { id: item.orderId || "" })
      );
    }
    showHandoff(item);
  } finally {
    clearInterval(progTimer);
    state.checkingBusy = false;
    setCheckButtonState({ svc: currentService(), priceText: formatPrice(currentService().price), loading: false });
  }
}

/* ---------------- Camera / Photo Scanner ---------------- */
function getScannerPreferKind(svc = currentService()) {
  const fields = resolveServiceFields(svc);
  const first = fields && fields[0];
  if (!first || first.imeiOnly) return "imei";
  const name = String(first.name || "").toLowerCase();
  if (name.includes("imei") || name.includes("meid")) return "imei";
  if (/\b(sn|serial(?:\s*(?:no|number))?)\b/i.test(name)) return "serial";
  return "imei";
}

function renderScanCandidates(candidates) {
  const bar = $("scanCandidatesBar");
  if (!bar) return;
  const list = Array.isArray(candidates) ? candidates.slice(0, 4) : [];
  if (list.length <= 1) {
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }
  const activeVal = rawId();
  bar.hidden = false;
  bar.innerHTML =
    `<span class="scan-cand-label">${escapeHtml(t("detectedLabel"))}</span>` +
    list
      .map(
        (c) =>
          `<button type="button" class="scan-cand-pill${c.value === activeVal ? " on" : ""}" data-val="${escapeHtml(c.value)}"><b>${escapeHtml(c.label)}</b> · ${escapeHtml(c.value)}</button>`
      )
      .join("");
  bar.querySelectorAll("[data-val]").forEach((btn) => {
    btn.onclick = () => {
      const val = btn.getAttribute("data-val") || "";
      setPrimaryDeviceValue(val);
      renderScanCandidates(list);
      paintHome();
      showToast(t("toastSelectedVal", { val }));
    };
  });
}

function applyScanResult(result) {
  if (!result || !result.primary) return false;
  setPrimaryDeviceValue(result.primary);
  setBanner("");
  renderScanCandidates(result.candidates || []);
  paintHome();
  const label = result.candidates && result.candidates[0] ? result.candidates[0].label : "ID";
  const via = result.method === "ocr" ? t("viaOcr") : t("viaBarcode");
  showToast(t("scannedToast", { label, via }));
  return true;
}

let scanTimer = 0;
let scanBusy = false;
let scanTickCount = 0;

async function captureCameraFrame() {
  const video = $("video");
  const tip = $("scanTip");
  if (!video || !state.stream || scanBusy) return;
  scanBusy = true;
  if (tip) tip.textContent = t("scanTipReading");
  try {
    const res = await Scanner.scanImage(video, {
      preferKind: getScannerPreferKind(),
      allowOcr: true,
      fastOnly: false,
      maxDim: 1600,
    });
    if (applyScanResult(res)) {
      closeCamera();
      return;
    }
    if (tip) tip.textContent = t("scanTipNone");
  } catch (err) {
    console.error("Capture OCR failed:", err);
    if (tip) tip.textContent = t("scanTipDefault");
  } finally {
    scanBusy = false;
  }
}

async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setBanner(t("errNoLiveCamera"));
    return;
  }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch (e) {
    setBanner(t("errCameraBlocked"));
    return;
  }
  const tip = $("scanTip");
  if (tip) tip.textContent = t("scanTipDefault");
  $("video").srcObject = state.stream;
  $("scanner").classList.add("on");
  scanTickCount = 0;

  const tick = async () => {
    if (!$("scanner").classList.contains("on")) return;
    const video = $("video");
    if (!scanBusy && video && video.readyState >= 2 && video.videoWidth > 0 && Scanner) {
      scanBusy = true;
      scanTickCount += 1;
      const runPeriodicOcr = scanTickCount % 6 === 5;
      try {
        const res = await Scanner.scanImage(video, {
          preferKind: getScannerPreferKind(),
          fastOnly: true,
          allowOcr: runPeriodicOcr,
          singlePass: true,
          maxDim: 1280,
        });
        if (applyScanResult(res)) {
          closeCamera();
          return;
        }
      } catch (e) {
      } finally {
        scanBusy = false;
      }
    }
    scanTimer = setTimeout(tick, 320);
  };
  scanTimer = setTimeout(tick, 350);
}

function closeCamera() {
  $("scanner").classList.remove("on");
  clearTimeout(scanTimer);
  scanBusy = false;
  if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
  state.stream = null;
}

/* ---------------- Account, Legal, Local Utility & Install Modals ---------------- */
let activeKeyEditTarget = null;

function setAccountKeyEditMode(target) {
  const next = target === "php" || target === "dhru" ? target : null;
  activeKeyEditTarget = next;
  const phpInput = $("accPhpKeyInput");
  const dhruInput = $("accDhruKeyInput");
  const phpRow = $("accPhpRow");
  const dhruRow = $("accDhruRow");
  const phpBtn = $("accPhpChangeBtn");
  const dhruBtn = $("accDhruChangeBtn");
  const bar = $("accApiActionBar");

  if (phpInput) {
    const editingPhp = next === "php";
    phpInput.readOnly = !editingPhp;
    phpInput.tabIndex = editingPhp ? 0 : -1;
    phpInput.setAttribute("aria-readonly", editingPhp ? "false" : "true");
    if (phpRow) phpRow.classList.toggle("editing", editingPhp);
    if (phpBtn) phpBtn.setAttribute("aria-pressed", editingPhp ? "true" : "false");
  }
  if (dhruInput) {
    const editingDhru = next === "dhru";
    dhruInput.readOnly = !editingDhru;
    dhruInput.tabIndex = editingDhru ? 0 : -1;
    dhruInput.setAttribute("aria-readonly", editingDhru ? "false" : "true");
    if (dhruRow) dhruRow.classList.toggle("editing", editingDhru);
    if (dhruBtn) dhruBtn.setAttribute("aria-pressed", editingDhru ? "true" : "false");
  }
  if (bar) bar.hidden = next === null;

  if (next) {
    if ($("accApiKeysDetails")) $("accApiKeysDetails").open = true;
    const targetInput = next === "php" ? phpInput : dhruInput;
    if (targetInput) {
      setTimeout(() => {
        targetInput.focus();
        targetInput.select();
      }, 20);
    }
  }
}

function detectAccountApiMode(u, phpKey, dhruKey) {
  const hasPhpKey = Boolean(phpKey);
  const hasDhruKey = Boolean(dhruKey);
  const hasPhpSvc = state.services.some((s) => s.apiSource !== "dhru" && s.apiSource !== "desktop-server");
  const hasDhruSvc = state.services.some((s) => s.apiSource === "dhru" || s.apiSource === "desktop-server");
  // If both keys are identical (e.g. DHRU Fusion returns same key in api_key & dhru_api_key)
  // or account only uses DHRU services, display ONLY DHRU API.
  if (hasDhruKey && (!hasPhpKey || phpKey === dhruKey || (hasDhruSvc && !hasPhpSvc))) {
    return "dhru";
  }
  if (hasPhpKey && (!hasDhruKey || (hasPhpSvc && !hasDhruSvc))) {
    return "php";
  }
  if (hasDhruSvc && !hasPhpSvc) return "dhru";
  if (hasPhpSvc && !hasDhruSvc) return "php";
  return "both";
}

function paintAccountModalFields(preserveEditing = false) {
  const u = state.account.user;
  if (!u) return;
  const od = userOverdueRemainNum();
  const balText = od > 0.00001
    ? `${formatCredit(userBalanceNum())} · OD ${formatCredit(od)}`
    : formatCredit(userBalanceNum());
  $("accUser").textContent = u.username || "-";
  $("accRole").textContent = localizeRole(u.role || "User");
  $("accBalance").textContent = balText;
  $("accSvcCount").textContent = t("servicesCount", { count: state.services.length });

  const phpKey = String(state.account.phpApiKey || u.php_api_key || u.api_key || "").trim();
  const dhruKey = String(state.account.dhruApiKey || u.dhru_api_key || "").trim();
  const keyMode = detectAccountApiMode(u, phpKey, dhruKey);

  if ($("accPhpKeyInput") && !(preserveEditing && activeKeyEditTarget === "php")) {
    $("accPhpKeyInput").value = phpKey;
  }
  if ($("accDhruKeyInput") && !(preserveEditing && activeKeyEditTarget === "dhru")) {
    $("accDhruKeyInput").value = dhruKey;
  }
  if ($("accPhpRow")) $("accPhpRow").hidden = keyMode === "dhru";
  if ($("accDhruRow")) $("accDhruRow").hidden = keyMode === "php";
  if ($("accApiSummary")) {
    $("accApiSummary").textContent =
      keyMode === "dhru"
        ? t("accLblDhruKey")
        : keyMode === "php"
          ? t("accLblPhpKey")
          : t("accApiSummary");
  }
  if ($("accPhpCopyBtn")) {
    $("accPhpCopyBtn").innerHTML = ICONS.copy;
    $("accPhpCopyBtn").hidden = !phpKey;
  }
  if ($("accDhruCopyBtn")) {
    $("accDhruCopyBtn").innerHTML = ICONS.copy;
    $("accDhruCopyBtn").hidden = !dhruKey;
  }
  if ($("delModalDesc")) {
    $("delModalDesc").textContent = t("delModalDesc", { user: u.username || "account" });
  }
  paintAllUserAvatars();
}

function closeAccountModal() {
  setAccountKeyEditMode(null);
  paintAccountModalFields(false);
  $("accountModal").classList.remove("on");
}

function openAccountModal() {
  if (!state.account.token || !state.account.user) {
    show("auth");
    return;
  }
  setAccountKeyEditMode(null);
  paintAccountModalFields(false);
  $("accountModal").classList.add("on");
  syncUserAvatar(true).catch(() => null);
  ApiClient.me(state.account.serverBase, state.account.token)
    .then((resp) => {
      if (isAuthInvalidResponse(resp)) {
        forceSessionLogout(resp?.data?.code, resp?.data?.message);
        return;
      }
      if (resp && resp.data && resp.data.success && resp.data.user) {
        state.account.user = resp.data.user;
        save();
        syncUserAvatar(false).catch(() => null);
        if ($("accountModal").classList.contains("on")) paintAccountModalFields(true);
        if ($("home").classList.contains("on")) paintHome();
        if ($("settings").classList.contains("on")) paintSettings();
      }
    })
    .catch(() => null);
}

function clearDepositPollTimer() {
  if (depositPollTimer) {
    clearTimeout(depositPollTimer);
    depositPollTimer = 0;
  }
}

function stopDepositPoll() {
  clearDepositPollTimer();
  if (depositStreamCtrl && typeof depositStreamCtrl.abort === "function") {
    depositStreamCtrl.abort();
    depositStreamCtrl = null;
  }
}

function closeDepositModal() {
  stopDepositPoll();
  if ($("depositModal")) $("depositModal").classList.remove("on");
}

function selectedGatewayObj() {
  return depositGateways.find((g) => String(g.id) === String(selectedDepositGateway)) || null;
}

function paintDepositBalance() {
  const chip = $("depBalChip");
  if (chip) chip.textContent = formatCredit(userBalanceNum());
}

function isDepositOrderConfirmedPaid(data) {
  if (!data || typeof data !== "object") return false;
  if (data.paid === true) return true;
  if (data.paid === false) return false;
  const st = String(data.status || "").trim().toLowerCase();
  return st === "paid" || st === "completed" || st === "succeeded" || st === "settled";
}

function isDepositOrderCancelled(data) {
  if (!data || typeof data !== "object") return false;
  if (data.cancelled === true || data.canceled === true) return true;
  const st = String(data.status || "").trim().toLowerCase();
  return st === "cancelled" || st === "canceled" || st === "expired" || st === "failed";
}

async function applyDepositPaidConfirmation(data) {
  if (!activeDepositOrder || activeDepositOrder.paid) return;
  activeDepositOrder.paid = true;
  activeDepositOrder.cancelled = false;
  activeDepositOrder.status = (data && data.status) || "Paid";
  if (data && data.notification) activeDepositOrder.notification = data.notification;
  stopDepositPoll();

  if (data && data.balance !== undefined && data.balance !== null && Number.isFinite(Number(data.balance)) && state.account.user) {
    state.account.user.balance = Number(data.balance);
    state.account.user.credit = Number(data.balance);
  }
  save();
  await syncUserProfileAndServices({ force: true }).catch(() => null);
  paintDepositBalance();
  paintHome();
  if ($("accountModal") && $("accountModal").classList.contains("on")) paintAccountModalFields();
  if ($("settings") && $("settings").classList.contains("on")) paintSettings();
  renderDepositOrderView();

  const notif = data && data.notification && typeof data.notification === "object" ? data.notification : null;
  const msgText = (notif && notif.body) || t("depPaidToast", { bal: formatCredit(userBalanceNum()) });
  const titleText = (notif && notif.title) || t("depStatusPaid");
  playReadyChime();
  showToast(msgText);
  setBanner(msgText, { kind: "ok" });
  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    try {
      const n = new Notification(`GsmUnlock247 · ${titleText}`, {
        body: msgText,
        icon: "./assets/icon-circle-192.png",
        tag: `gsm247-deposit-${activeDepositOrder.invoice_id || activeDepositOrder.order_id || Date.now()}`,
      });
      n.onclick = () => {
        try {
          window.focus();
        } catch (e) {}
        n.close();
      };
    } catch (e) {}
  }
}

function applyDepositCancelledState(data) {
  if (!activeDepositOrder || activeDepositOrder.paid || activeDepositOrder.cancelled) return;
  activeDepositOrder.cancelled = true;
  activeDepositOrder.paid = false;
  activeDepositOrder.status = (data && data.status) || "Cancelled";
  stopDepositPoll();
  renderDepositOrderView();
  showToast((data && data.message) || t("depStatusCancelled"));
}

function scheduleDepositPoll(delayMs = 4500) {
  clearDepositPollTimer();
  const modal = $("depositModal");
  if (!modal || !modal.classList.contains("on") || !activeDepositOrder || activeDepositOrder.paid || activeDepositOrder.cancelled) return;
  depositPollTimer = setTimeout(() => pollDepositStatus(false), delayMs);
}

function startDepositRealtimeWatch() {
  stopDepositPoll();
  const modal = $("depositModal");
  if (!modal || !modal.classList.contains("on") || !activeDepositOrder || activeDepositOrder.paid || activeDepositOrder.cancelled || !state.account.token) return;
  const invoiceId = activeDepositOrder.invoice_id || activeDepositOrder.order_id;
  if (!invoiceId) return;

  scheduleDepositPoll(4500);

  if (typeof ApiClient.streamDepositStatus === "function" && depositStreamFailStreak < 2) {
    depositStreamCtrl = ApiClient.streamDepositStatus(state.account.serverBase, {
      token: state.account.token,
      invoiceId,
      onEvent(evName, payload) {
        if (!activeDepositOrder || activeDepositOrder.paid) return;
        depositStreamFailStreak = 0;
        if (evName === "deposit_paid" || isDepositOrderConfirmedPaid(payload)) {
          applyDepositPaidConfirmation(payload);
        } else if (evName === "deposit_cancelled" || isDepositOrderCancelled(payload)) {
          applyDepositCancelledState(payload);
        }
      },
      onEnd(statusCode) {
        depositStreamCtrl = null;
        if (statusCode === 404 || statusCode === 405 || statusCode === 502) {
          depositStreamFailStreak += 1;
          return;
        }
        const modalStillOpen = $("depositModal") && $("depositModal").classList.contains("on");
        if (modalStillOpen && activeDepositOrder && !activeDepositOrder.paid && !activeDepositOrder.cancelled && statusCode === 200) {
          setTimeout(() => startDepositRealtimeWatch(), 800);
        }
      },
    });
  }
}

async function copyDepositValue(val) {
  const clean = String(val || "").trim();
  if (!clean) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(clean);
    }
    showToast(`${t("depCopyOk")}: ${clean}`);
  } catch (e) {
    showToast(clean);
  }
}

const DEPOSIT_VND_RATE = 25500;

function resolveDepositVndRate(gw) {
  const srv = Number(gw && gw.rate_vnd);
  return Number.isFinite(srv) && srv > 1000 ? srv : DEPOSIT_VND_RATE;
}

function formatDepositLimit(gw) {
  const rawMin = Number(gw && gw.min_limit) > 0 ? Number(gw.min_limit) : 1;
  const rawMax = Number(gw && gw.max_limit) > 0 ? Number(gw.max_limit) : 10000;
  const cur = String((gw && gw.currency) || "").trim().toUpperCase();
  const rateVnd = resolveDepositVndRate(gw);
  const isVnd = cur === "VND" && rawMin >= 1000;
  if (isVnd) {
    const min = Math.max(1, Math.ceil(rawMin / rateVnd));
    const max = rawMax >= 1000 ? Math.max(min, Math.floor(rawMax / rateVnd)) : 10000;
    const shortLabel = t("depLimitFmt", { min, max });
    const vndRange = `${Math.round(rawMin).toLocaleString("en-US")}–${Math.round(rawMax).toLocaleString("en-US")} VND`;
    return { min, max, isVnd: true, rateVnd, shortLabel, label: `${shortLabel} (${vndRange})` };
  }
  const shortLabel = t("depLimitFmt", { min: rawMin, max: rawMax });
  return { min: rawMin, max: rawMax, isVnd: false, rateVnd, shortLabel, label: shortLabel };
}

function updateDepositLimitHint(gw) {
  const hintEl = $("depLimitHint");
  if (!hintEl || !gw) return;
  const lim = formatDepositLimit(gw);
  const amt = Number($("depositAmountInput") && $("depositAmountInput").value);
  if (lim.isVnd && Number.isFinite(amt) && amt >= lim.min && amt <= lim.max) {
    hintEl.textContent = `${lim.shortLabel} · ≈ ${Math.round(amt * lim.rateVnd).toLocaleString("en-US")} VND`;
  } else {
    hintEl.textContent = lim.shortLabel;
  }
}

function renderDepositGateways() {
  const stateEl = $("depositGwState");
  const listEl = $("depositGwList");
  const wrapEl = $("depositAmountWrap");
  if (!stateEl || !listEl || !wrapEl) return;

  if (depositLoadingGw) {
    stateEl.hidden = false;
    stateEl.innerHTML = `<span>${escapeHtml(t("depLoadingGw"))}</span>`;
    listEl.innerHTML = "";
    wrapEl.hidden = true;
    return;
  }

  if (!depositGateways.length) {
    stateEl.hidden = false;
    stateEl.innerHTML = `<span>${escapeHtml(t("depNoGw"))}</span><button type="button" class="ghost" id="depositRetryGwBtn" style="height:34px;padding:0 14px;font-size:12px">${escapeHtml(t("depRetryGw"))}</button>`;
    const retryBtn = $("depositRetryGwBtn");
    if (retryBtn) retryBtn.onclick = () => loadDepositGateways(true);
    listEl.innerHTML = "";
    wrapEl.hidden = true;
    return;
  }

  stateEl.hidden = true;
  stateEl.innerHTML = "";
  wrapEl.hidden = false;

  if (!selectedGatewayObj()) {
    selectedDepositGateway = String(depositGateways[0].id);
  }

  listEl.innerHTML = depositGateways
    .map((gw) => {
      const idStr = String(gw.id);
      const active = idStr === String(selectedDepositGateway);
      const { label } = formatDepositLimit(gw);
      const rawCharge = String(gw.charge ?? "").trim();
      const feePart = rawCharge && rawCharge !== "0" && rawCharge !== "0%" ? ` · ${t("depFeeFmt", { fee: rawCharge })}` : "";
      const cur = String(gw.currency || "USD").trim();
      return `
        <button type="button" class="dep-gw-btn${active ? " on" : ""}" data-gw="${escapeHtml(idStr)}">
          <span class="dep-gw-info">
            <span class="dep-gw-name">${escapeHtml(gw.name || idStr)}</span>
            <span class="dep-gw-sub">${escapeHtml(label + feePart)}</span>
          </span>
          <span class="dep-gw-cur">${escapeHtml(cur)}</span>
        </button>
      `;
    })
    .join("");

  listEl.querySelectorAll("[data-gw]").forEach((btn) => {
    btn.onclick = () => {
      selectedDepositGateway = btn.dataset.gw || "";
      if ($("depositFormErr")) $("depositFormErr").hidden = true;
      renderDepositGateways();
    };
  });

  const activeGw = selectedGatewayObj();
  if (activeGw) updateDepositLimitHint(activeGw);
}

async function loadDepositGateways(force = false) {
  if (!state.account.token) return;
  if (!force && depositGateways.length) {
    renderDepositGateways();
    return;
  }
  depositLoadingGw = true;
  renderDepositGateways();
  try {
    const resp = await ApiClient.depositGateways(state.account.serverBase, state.account.token);
    if (resp && resp.status === 401) {
      closeDepositModal();
      state.account.token = "";
      save();
      show("auth");
      showToast(t("toastSessionExpired"));
      return;
    }
    const list = resp && resp.data && Array.isArray(resp.data.data)
      ? resp.data.data
      : resp && resp.data && Array.isArray(resp.data.gateways)
        ? resp.data.gateways
        : [];
    depositGateways = list;
    if (list.length && !selectedGatewayObj()) {
      const pay2sGw = state.lang === "vi" ? list.find((g) => /pay2s|vietqr/i.test(`${g.name || ""} ${g.currency || ""}`)) : null;
      selectedDepositGateway = String((pay2sGw || list[0]).id);
    }
  } catch (e) {
    depositGateways = [];
  } finally {
    depositLoadingGw = false;
    renderDepositGateways();
  }
}

function buildVietQrDepositRows(rows, order) {
  const vq = order.vietqr;
  const qrUrl = String(vq.qr_image || "").trim();
  const qrHint = t("depScanHintVietQr");
  if (vq.bank_name || vq.bank_code) rows.push({ label: t("depBankName"), value: String(vq.bank_name || vq.bank_code), copy: "" });
  if (vq.account_number) rows.push({ label: t("depAccNum"), value: String(vq.account_number), copy: String(vq.account_number) });
  if (vq.account_name) rows.push({ label: t("depAccName"), value: String(vq.account_name), copy: "" });
  const rawVnd = String(vq.amount_vnd || order.amount_vnd || "").trim();
  const fmtVnd = String(order.amount_vnd_fmt || (rawVnd ? `${Math.round(Number(rawVnd) || 0).toLocaleString("en-US")} VND` : "")).trim();
  if (fmtVnd) rows.push({ label: t("depAmountVnd"), value: fmtVnd, copy: rawVnd || fmtVnd });
  const memo = String(vq.memo || order.memo || "").trim();
  if (memo) rows.push({ label: t("depMemo"), value: memo, copy: memo });
  return { qrUrl, qrHint, rows };
}

function buildUsdtDepositRows(rows, order, gw) {
  const u = order.usdt;
  const isTrc20 = Boolean(gw && /trc\s*20/i.test(`${gw.name || ""} ${gw.currency || ""}`));
  const network = isTrc20 ? "TRC20" : "BEP20";
  const addr = isTrc20
    ? String((gw && gw.wallet_address) || u.trc20_address || u.bep20_address || "").trim()
    : String((gw && gw.wallet_address) || u.bep20_address || u.trc20_address || "").trim();
  const qrUrl = isTrc20 && addr
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(addr)}`
    : String(u.qr_image || (addr ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(addr)}` : "")).trim();
  const qrHint = t("depScanHintUsdt");
  rows.push({ label: t("depNetwork"), value: network, copy: "" });
  if (addr) rows.push({ label: t("depWalletAddr"), value: addr, copy: addr });
  const usdtAmt = String(u.amount || order.amount_usd || "").trim();
  if (usdtAmt) rows.push({ label: t("depAmountUsdt"), value: `${usdtAmt} USDT`, copy: usdtAmt });
  const memo = String(u.memo || order.memo || "").trim();
  if (memo) rows.push({ label: t("depMemo"), value: memo, copy: memo });
  return { qrUrl, qrHint, rows };
}

function buildServerDrivenDepositRows(order) {
  const rows = [];
  const orderCode = String(order.order_id || order.invoice_id || "").trim();
  const srvRows = order.display_rows
    .filter((r) => r && r.label && r.value !== undefined && r.value !== null && String(r.value).trim() !== "")
    .map((r) => ({
      label: String(r.label),
      value: String(r.value),
      copy: r.copy ? String(r.copy) : "",
    }));
  if (orderCode && !srvRows.some((r) => r.value === orderCode)) {
    rows.push({ label: t("depOrderId"), value: orderCode, copy: "" });
  }
  rows.push(...srvRows);
  const qrUrl = String(order.qr_image || (order.vietqr && order.vietqr.qr_image) || (order.usdt && order.usdt.qr_image) || "").trim();
  const isVnd = Boolean(order.vietqr || /pay2s|vietqr|vnd/i.test(String(order.gateway || "")));
  const isCrypto = Boolean(order.usdt && /usdt|crypto|binance|trc\s*20|bep\s*20/i.test(String(order.gateway || "")));
  const qrHint = order.qr_hint
    ? String(order.qr_hint)
    : isVnd
      ? t("depScanHintVietQr")
      : isCrypto
        ? t("depScanHintUsdt")
        : t("depScanHintCheckout");
  return { qrUrl, qrHint, rows };
}

function buildDepositRows(order, gw) {
  if (Array.isArray(order.display_rows) && order.display_rows.length) {
    return buildServerDrivenDepositRows(order);
  }
  const rows = [];
  const orderCode = String(order.order_id || order.invoice_id || "").trim();
  if (orderCode) rows.push({ label: t("depOrderId"), value: orderCode, copy: "" });

  const gwText = `${(gw && gw.name) || order.gateway || ""} ${(gw && gw.currency) || ""}`;
  const gwKind = String((gw && gw.gateway_kind) || order.gateway_kind || "").toLowerCase();
  const isVndGw = gwKind === "vietqr" || /pay2s|vietqr|vnd/i.test(gwText);
  const isCheckoutGw = gwKind === "checkout_qr" || gwKind === "checkout" || /gsm\s*pay|ipayway|stripe|paypal/i.test(gwText);
  const isCryptoGw = !isVndGw && !isCheckoutGw && (gwKind === "crypto" || /usdt|crypto|binance|trc\s*20|bep\s*20/i.test(gwText));
  const hasVietQr = Boolean(order.vietqr && (order.vietqr.account_number || order.vietqr.qr_image || order.vietqr.bank_name));
  const hasUsdt = Boolean(isCryptoGw && order.usdt && (order.usdt.bep20_address || order.usdt.trc20_address || order.usdt.qr_image || (gw && gw.wallet_address)));

  if (hasVietQr) return buildVietQrDepositRows(rows, order);
  if (hasUsdt) return buildUsdtDepositRows(rows, order, gw);

  if (order.gateway || (gw && gw.name)) rows.push({ label: "Gateway", value: String(order.gateway || gw.name), copy: "" });
  if (order.amount_usd) rows.push({ label: t("depAmountLabel"), value: `$${Number(order.amount_usd).toFixed(2)}`, copy: "" });
  if (gw && gw.account_number) rows.push({ label: t("depAccNum"), value: String(gw.account_number), copy: String(gw.account_number) });
  if (gw && gw.wallet_address) rows.push({ label: t("depWalletAddr"), value: String(gw.wallet_address), copy: String(gw.wallet_address) });
  if (order.memo) rows.push({ label: t("depMemo"), value: String(order.memo), copy: String(order.memo) });
  const qrUrl = String(order.qr_image || "").trim();
  return { qrUrl, qrHint: qrUrl ? t("depScanHintCheckout") : "", rows };
}

function renderDepositOrderView() {
  const order = activeDepositOrder;
  const formView = $("depositFormView");
  const orderView = $("depositOrderView");
  if (!order || !formView || !orderView) return;

  formView.hidden = true;
  orderView.hidden = false;

  const isPaid = Boolean(order.paid);
  const isCancelled = !isPaid && Boolean(order.cancelled);
  const statusBar = $("depositStatusBar");
  const statusTxt = $("depositStatusText");
  if (statusBar) {
    statusBar.classList.toggle("paid", isPaid);
    statusBar.classList.toggle("cancelled", isCancelled);
  }
  if (statusTxt) {
    statusTxt.textContent = isPaid ? t("depStatusPaid") : isCancelled ? t("depStatusCancelled") : t("depStatusWaiting");
  }

  const gw = depositGateways.find((g) => String(g.id) === String(order.gateway_id || selectedDepositGateway)) || selectedGatewayObj();
  const { qrUrl, qrHint, rows } = buildDepositRows(order, gw);

  const qrWrap = $("depositQrWrap");
  const qrImg = $("depositQrImg");
  const qrHintEl = $("depositQrHint");
  const safeQr = /^(?:https?:\/\/|data:image\/)/i.test(qrUrl) ? qrUrl : "";
  if (qrWrap && qrImg) {
    if (safeQr && !isPaid && !isCancelled) {
      qrWrap.hidden = false;
      qrImg.src = safeQr;
      if (qrHintEl) qrHintEl.textContent = qrHint;
    } else {
      qrWrap.hidden = true;
      qrImg.removeAttribute("src");
    }
  }

  const card = $("depositDetailsCard");
  if (card) {
    card.innerHTML = rows
      .map((row) => {
        if (row.copy) {
          return `
            <button type="button" class="dep-row copyable" data-copy-val="${escapeHtml(row.copy)}" title="${escapeHtml(t("depTapCopy"))}">
              <span class="dep-row-k">${escapeHtml(row.label)}</span>
              <span class="dep-row-v"><span>${escapeHtml(row.value)}</span><span class="dep-copy-pill">COPY</span></span>
            </button>
          `;
        }
        return `
          <div class="dep-row">
            <span class="dep-row-k">${escapeHtml(row.label)}</span>
            <span class="dep-row-v">${escapeHtml(row.value)}</span>
          </div>
        `;
      })
      .join("");
    card.querySelectorAll("[data-copy-val]").forEach((btn) => {
      btn.onclick = () => copyDepositValue(btn.dataset.copyVal);
    });
  }

  const checkBtn = $("depositCheckBtn");
  if (checkBtn) {
    checkBtn.hidden = isPaid || isCancelled;
    checkBtn.disabled = depositChecking || isPaid || isCancelled;
    checkBtn.textContent = depositChecking ? t("depChecking") : t("depBtnCheck");
  }
}

async function handleCreateDeposit() {
  const errEl = $("depositFormErr");
  const createBtn = $("depositCreateBtn");
  const gw = selectedGatewayObj();
  if (!gw) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = t("depErrSelectGw");
    }
    return;
  }
  const amount = Number($("depositAmountInput") && $("depositAmountInput").value);
  const { min, max } = formatDepositLimit(gw);
  if (!Number.isFinite(amount) || amount < min || amount > max) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = t("depErrMinMax", { min, max });
    }
    return;
  }
  if (errEl) errEl.hidden = true;
  depositCreating = true;
  requestOrderNotificationPermissionOnce();
  if (createBtn) {
    createBtn.disabled = true;
    createBtn.textContent = t("depCreating");
  }
  try {
    const resp = await ApiClient.createDeposit(state.account.serverBase, {
      token: state.account.token,
      amount,
      gateway: gw.name || gw.id,
    });
    const data = resp && resp.data;
    if (!resp || resp.status >= 400 || !data || !data.success) {
      if (resp && resp.status === 401) {
        closeDepositModal();
        state.account.token = "";
        save();
        show("auth");
        showToast(t("toastSessionExpired"));
        return;
      }
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = localizeMsg((data && data.message) || t("depErrCreate"));
      }
      return;
    }
    const initialPaid = isDepositOrderConfirmedPaid(data);
    activeDepositOrder = Object.assign({ gateway_id: gw.id }, data, {
      paid: initialPaid,
      cancelled: isDepositOrderCancelled(data),
    });
    renderDepositOrderView();
    if (!initialPaid && !activeDepositOrder.cancelled) {
      startDepositRealtimeWatch();
    }
  } catch (e) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = t("depErrCreate");
    }
  } finally {
    depositCreating = false;
    if (createBtn) {
      createBtn.disabled = false;
      createBtn.textContent = t("depBtnCreate");
    }
  }
}

async function pollDepositStatus(manual = false) {
  clearDepositPollTimer();
  if (!activeDepositOrder || activeDepositOrder.paid || activeDepositOrder.cancelled || !state.account.token) return;
  const invoiceId = activeDepositOrder.invoice_id || activeDepositOrder.order_id;
  if (!invoiceId) return;
  if (manual) {
    depositChecking = true;
    renderDepositOrderView();
  }
  try {
    const resp = await ApiClient.depositStatus(state.account.serverBase, {
      token: state.account.token,
      invoiceId,
    });
    const data = resp && resp.data;
    if (isDepositOrderConfirmedPaid(data)) {
      await applyDepositPaidConfirmation(data);
      return;
    }
    if (isDepositOrderCancelled(data)) {
      applyDepositCancelledState(data);
      return;
    }
    if (data && data.status) {
      activeDepositOrder.status = data.status;
    }
    if (manual) {
      showToast(t("depStatusWaiting"));
    }
  } catch (e) {
  } finally {
    depositChecking = false;
    if (activeDepositOrder && !activeDepositOrder.paid && !activeDepositOrder.cancelled) {
      if (manual) renderDepositOrderView();
      scheduleDepositPoll(4500);
    }
  }
}

function resetDepositToForm() {
  stopDepositPoll();
  activeDepositOrder = null;
  if ($("depositFormErr")) $("depositFormErr").hidden = true;
  if ($("depositFormView")) $("depositFormView").hidden = false;
  if ($("depositOrderView")) $("depositOrderView").hidden = true;
  renderDepositGateways();
}

/* ---------------- Notification Center ---------------- */
function normalizeNotificationItem(raw, idx = 0) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const id = String(obj.id || obj.notification_id || obj.uuid || `${obj.created_at || obj.time || "n"}-${idx}`);
  const title = String(obj.title || obj.subject || obj.heading || "").trim();
  const body = String(obj.message || obj.body || obj.content || obj.description || obj.text || "").trim();
  const type = String(obj.type || obj.level || obj.category || "info").trim().toLowerCase();
  const createdAt = obj.created_at || obj.createdAt || obj.time || obj.timestamp || obj.date || "";
  const url = String(obj.url || obj.link || obj.action_url || obj.action || "").trim();
  const serverRead = obj.is_read === true || obj.is_read === 1 || obj.read === true || obj.read === 1;
  return { id, title, body, type, createdAt, url, serverRead };
}

function isNotificationRead(item) {
  if (!item) return true;
  if (item.serverRead) return true;
  return Array.isArray(state.readNotifIds) && state.readNotifIds.includes(String(item.id));
}

function parseNotificationTimestamp(raw) {
  if (!raw) return 0;
  if (typeof raw === "number") return raw < 1e12 ? raw * 1000 : raw;
  const num = Number(raw);
  if (Number.isFinite(num) && String(raw).trim().length >= 10) {
    return num < 1e12 ? num * 1000 : num;
  }
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : 0;
}

function formatNotificationTime(raw) {
  const ms = parseNotificationTimestamp(raw);
  if (!ms) return String(raw || "");
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return t("notificationsJustNow");
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t("notificationsMinAgo", { count: diffMin });
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return t("notificationsHourAgo", { count: diffHr });
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay <= 7) return t("notificationsDayAgo", { count: diffDay });
  try {
    return new Date(ms).toLocaleDateString(state.lang === "vi" ? "vi-VN" : "en-US", {
      month: "short",
      day: "numeric",
    });
  } catch (e) {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function unreadNotificationsCount() {
  return (state.notifications || []).filter((item) => !isNotificationRead(item)).length;
}

function updateNotificationBadge() {
  const count = unreadNotificationsCount();
  const badge = $("notifBadge");
  const btn = $("homeNotifBtn");
  if (badge) {
    badge.hidden = count <= 0;
    badge.textContent = count > 99 ? "99+" : String(count);
  }
  if (btn) btn.classList.toggle("has-unread", count > 0);
}

function markNotificationRead(id) {
  const key = String(id || "");
  if (!key) return;
  if (!Array.isArray(state.readNotifIds)) state.readNotifIds = [];
  if (!state.readNotifIds.includes(key)) {
    state.readNotifIds.push(key);
    save();
  }
  updateNotificationBadge();
}

function renderNotificationsModal() {
  const listEl = $("notifItems");
  const emptyEl = $("notifEmpty");
  const markBtn = $("notifMarkAllBtn");
  if (!listEl || !emptyEl) return;

  const items = Array.isArray(state.notifications) ? state.notifications : [];
  const unreadCount = unreadNotificationsCount();
  if (markBtn) {
    markBtn.disabled = unreadCount === 0;
    markBtn.hidden = items.length === 0;
  }

  if (!items.length) {
    listEl.innerHTML = "";
    listEl.hidden = true;
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  listEl.hidden = false;
  listEl.innerHTML = items
    .map((item) => {
      const unread = !isNotificationRead(item);
      const tone =
        item.type === "promo" || item.type === "offer"
          ? "promo"
          : item.type === "success" || item.type === "order" || item.type === "deposit"
            ? "success"
            : item.type === "warning" || item.type === "danger" || item.type === "alert"
              ? "warn"
              : "info";
      const timeStr = formatNotificationTime(item.createdAt);
      const safeUrl = /^https?:\/\//i.test(item.url) ? item.url : "";
      const iconSvg =
        tone === "promo"
          ? ICONS.spark
          : tone === "success"
            ? ICONS.check
            : tone === "warn"
              ? ICONS.alert
              : ICONS.bell;
      return `
        <article class="notif-item ${unread ? "is-unread" : ""}" data-notif-id="${escapeHtml(item.id)}"${safeUrl ? ` data-notif-url="${escapeHtml(safeUrl)}"` : ""}>
          <div class="notif-item-ico tone-${tone}" aria-hidden="true">${iconSvg}</div>
          <div class="notif-item-body">
            <div class="notif-item-top">
              <strong class="notif-item-title">${escapeHtml(item.title || t("notificationsTitle"))}</strong>
              ${unread ? `<span class="notif-unread-dot" aria-hidden="true"></span>` : ""}
            </div>
            ${item.body ? `<p class="notif-item-text">${escapeHtml(item.body)}</p>` : ""}
            <div class="notif-item-meta">
              ${timeStr ? `<span class="notif-item-time">${escapeHtml(timeStr)}</span>` : ""}
              ${safeUrl ? `<span class="notif-item-link">${escapeHtml(t("notificationsActionView"))}</span>` : ""}
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  listEl.querySelectorAll(".notif-item").forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.notifId;
      const url = el.dataset.notifUrl;
      markNotificationRead(id);
      el.classList.remove("is-unread");
      const dot = el.querySelector(".notif-unread-dot");
      if (dot) dot.remove();
      if (markBtn) markBtn.disabled = unreadNotificationsCount() === 0;
      if (url && /^https?:\/\//i.test(url)) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    };
  });
}

async function syncNotifications() {
  if (!state.account.token || typeof ApiClient.notifications !== "function") return false;
  const resp = await ApiClient.notifications(state.account.serverBase, state.account.token).catch(() => null);
  if (!resp || !resp.data || !resp.data.success || !Array.isArray(resp.data.data)) return false;
  state.notifications = resp.data.data.map((item, idx) => normalizeNotificationItem(item, idx));
  save();
  updateNotificationBadge();
  if ($("notifModal") && $("notifModal").classList.contains("on")) {
    renderNotificationsModal();
  }
  return true;
}

function openNotificationsModal() {
  if (!state.account.token || !state.account.user) {
    show("auth");
    return;
  }
  renderNotificationsModal();
  if ($("notifModal")) $("notifModal").classList.add("on");
  syncNotifications().catch(() => null);
}

function closeNotificationsModal() {
  if ($("notifModal")) $("notifModal").classList.remove("on");
}

function markAllNotificationsRead() {
  const items = Array.isArray(state.notifications) ? state.notifications : [];
  if (!Array.isArray(state.readNotifIds)) state.readNotifIds = [];
  let changed = false;
  items.forEach((item) => {
    const key = String(item.id);
    if (!state.readNotifIds.includes(key)) {
      state.readNotifIds.push(key);
      changed = true;
    }
  });
  if (changed) save();
  updateNotificationBadge();
  renderNotificationsModal();
  showToast(t("notificationsAllReadToast"));
}

function openDepositModal() {
  if (isNativeAppRuntime()) return;
  if (!state.account.token || !state.account.user) {
    show("auth");
    return;
  }
  paintDepositBalance();
  if ($("depositFormErr")) $("depositFormErr").hidden = true;
  if (activeDepositOrder && (activeDepositOrder.paid || activeDepositOrder.cancelled)) {
    activeDepositOrder = null;
  }
  $("depositModal").classList.add("on");
  if (activeDepositOrder && !activeDepositOrder.paid && !activeDepositOrder.cancelled) {
    renderDepositOrderView();
    startDepositRealtimeWatch();
  } else {
    if ($("depositFormView")) $("depositFormView").hidden = false;
    if ($("depositOrderView")) $("depositOrderView").hidden = true;
    const amtEl = $("depositAmountInput");
    if (amtEl && !amtEl.value.trim()) {
      amtEl.value = "10";
      if ($("depositPresets")) {
        $("depositPresets").querySelectorAll("[data-amt]").forEach((b) => b.classList.toggle("on", b.dataset.amt === "10"));
      }
    }
    loadDepositGateways(false);
  }
}

function openLegalModal(kind) {
  const isPrivacy = kind !== "terms";
  $("legalModal").dataset.kind = isPrivacy ? "privacy" : "terms";
  $("legalKicker").innerHTML = `<b>◆</b> ${escapeHtml(t(isPrivacy ? "legalPrivKicker" : "legalTermsKicker"))}`;
  $("legalTitle").textContent = t(isPrivacy ? "legalPrivTitle" : "legalTermsTitle");
  $("legalBody").innerHTML = t(isPrivacy ? "legalPrivHtml" : "legalTermsHtml");
  $("legalModal").classList.add("on");
}

function renderLocalTool(value) {
  const res = analyzeLocalizedIdentifier(value || "");
  const box = $("localToolResult");
  if (!value || !String(value).trim()) {
    box.innerHTML = `<p>${escapeHtml(t("localEmpty"))}</p>`;
    return;
  }
  box.innerHTML = `
    <p><strong>${escapeHtml(t("localFormat"))}:</strong> ${escapeHtml(res.kind ? res.kind.toUpperCase() : "UNKNOWN")} · <strong>${escapeHtml(t("localStatus"))}:</strong> ${res.valid ? escapeHtml(t("localValid")) : escapeHtml(res.error || t("localInvalid"))}</p>
    ${res.normalized ? `<p><strong>${escapeHtml(t("localNormalized"))}:</strong> ${escapeHtml(res.normalized)}</p>` : ""}
    ${res.tac ? `<p><strong>TAC:</strong> ${escapeHtml(res.tac)} · <strong>RBI:</strong> ${escapeHtml(res.rbiLabel || "N/A")}</p>` : ""}
    <p><strong>${escapeHtml(t("localGuidance"))}:</strong> ${escapeHtml(res.formatHint)}</p>
  `;
}

async function performSignOutAndWipe(wipeLocalCards, opts = {}) {
  const token = state.account.token;
  const serverBase = state.account.serverBase;
  clearTimeout(bgOrderMonitorTimer);
  bgOrderMonitorTimer = 0;
  stopDepositPoll();
  depositGateways = [];
  selectedDepositGateway = "";
  activeDepositOrder = null;
  sessionPassForBio = "";
  closeDepositModal();
  $("accountModal").classList.remove("on");
  $("deleteAccountModal").classList.remove("on");
  state.account.token = "";
  state.account.user = null;
  state.account.avatarUrl = "";
  avatarSyncInFlight = "";
  avatarSyncedKey = "";
  state.account.phpApiKey = "";
  state.account.dhruApiKey = "";
  state.account.pendingToken = "";
  state.account.authMode = "login";
  state.account.regPendingEmail = "";
  state.account.regDraft = null;
  state.services = [];
  state.groups = [];
  state.liveOrders = [];
  state.lastSvcSyncAt = 0;
  state.lastSyncStatus = 0;
  state.fieldValues = {};
  state.primaryDeviceId = "";
  if ($("svcInputsWrap")) $("svcInputsWrap").dataset.sig = "";
  if ($("scanCandidatesBar")) {
    $("scanCandidatesBar").hidden = true;
    $("scanCandidatesBar").innerHTML = "";
  }
  if (wipeLocalCards) {
    state.history = [];
    localStorage.removeItem(STORAGE_KEY);
    if (Biometric && typeof Biometric.disable === "function") {
      await Biometric.disable({ apiClient: ApiClient, serverBase, token }).catch(() => null);
    }
  } else {
    save();
  }
  paintAllUserAvatars();
  if (!opts.skipLogout) {
    ApiClient.logout(serverBase, token).catch(() => null);
  }
  show("auth");
  if ($("authMsg")) {
    $("authMsg").className = opts.authNotice ? "auth-msg ok" : "auth-msg";
    $("authMsg").textContent = opts.authNotice || "";
  }
  showToast(opts.toastText || t(wipeLocalCards ? "toastSignedOutWiped" : "toastSignedOut"));
}

function isStandalonePwa() {
  if (isNativeAppRuntime()) return true;
  if (typeof window === "undefined") return false;
  return (
    window.navigator.standalone === true ||
    Boolean(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
  );
}

function isIosBrowser() {
  const ua = navigator.userAgent || "";
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

function isAndroidBrowser() {
  return /android/i.test(navigator.userAgent || "");
}

function isInAppWebView() {
  return /(Telegram|FBAN|FBAV|Zalo|Line|Instagram|MicroMessenger|BytedanceWebview|musical_ly)/i.test(navigator.userAgent || "");
}

function isIosThirdPartyBrowser() {
  if (!isIosBrowser()) return false;
  return /(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/i.test(navigator.userAgent || "") || isInAppWebView();
}

function getDeferredInstallPrompt() {
  return state.installPrompt || window.__deferredInstallPrompt || null;
}

function clearDeferredInstallPrompt() {
  state.installPrompt = null;
  window.__deferredInstallPrompt = null;
}

function maybeAutoOpenInstallModal() {
  if (isStandalonePwa()) return;
  const params = new URLSearchParams(window.location.search || "");
  const forceInstall = params.get("install") === "1";
  const isMobile = isIosBrowser() || /android/i.test(navigator.userAgent || "");
  if (!forceInstall && !isMobile) return;
  try {
    if (!forceInstall && sessionStorage.getItem("gsm247_install_prompted")) return;
    sessionStorage.setItem("gsm247_install_prompted", "1");
  } catch (e) {}
  openInstallModal();
}

function openInstallModal() {
  const isIos = isIosBrowser();
  const isAndroid = !isIos && isAndroidBrowser();
  const thirdPartyIos = isIosThirdPartyBrowser();
  const inApp = isInAppWebView();
  const promptEvent = isIos ? null : getDeferredInstallPrompt();
  const nowBtn = $("installNowBtn");
  const profileLink = $("installProfileLink");
  const subBadge = $("installSubBadge");
  if (nowBtn) nowBtn.hidden = true;
  if (profileLink) profileLink.hidden = true;

  if (isIos) {
    if (subBadge) subBadge.textContent = t("installSubBadgeIos");
    if (thirdPartyIos) {
      $("installGuideCopy").textContent = t("installGuideIosInApp");
    } else {
      if (profileLink) {
        profileLink.hidden = false;
        profileLink.innerHTML = `${ICONS.apple}<span>${escapeHtml(t("installIosProfileBtn"))}</span>`;
      }
      $("installGuideCopy").textContent = t("installGuideIosProfile");
    }
  } else if (isAndroid) {
    if (subBadge) subBadge.textContent = t("installSubBadgeAndroid");
    if (promptEvent) {
      if (nowBtn) {
        nowBtn.hidden = false;
        nowBtn.innerHTML = `${ICONS.android}<span>${escapeHtml(t("installAndroidBtn"))}</span>`;
      }
      $("installGuideCopy").textContent = t("installGuidePrompt");
    } else {
      $("installGuideCopy").textContent = inApp ? t("installGuideAndroidInApp") : t("installGuideBrowser");
    }
  } else {
    if (subBadge) subBadge.textContent = t("installSubBadge");
    if (promptEvent) {
      if (nowBtn) {
        nowBtn.hidden = false;
        nowBtn.innerHTML = `${ICONS.install}<span>${escapeHtml(t("btnInstallNow"))}</span>`;
      }
      $("installGuideCopy").textContent = t("installGuidePrompt");
    } else {
      $("installGuideCopy").textContent = t("installGuideBrowser");
    }
  }
  $("installModal").classList.add("on");
}

async function triggerInstallPrompt() {
  const promptEvent = getDeferredInstallPrompt();
  if (!promptEvent) {
    if (isIosBrowser() && !isStandalonePwa() && !isIosThirdPartyBrowser()) {
      showToast(t("toastIosProfileDownloading"));
      openInstallModal();
      window.location.assign("https://www.gsmunlock247.com/sign/ota/");
      return;
    }
    openInstallModal();
    return;
  }
  clearDeferredInstallPrompt();
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    paintAuth();
    paintHome();
    paintSettings();
    if (choice && choice.outcome === "accepted") {
      $("installModal").classList.remove("on");
      showToast(t("toastInstalling"));
      return;
    }
  } catch (err) {
    paintAuth();
    paintHome();
    paintSettings();
  }
  openInstallModal();
}

/* ---------------- Boot & Events ---------------- */
async function boot() {
  document.documentElement.classList.toggle("native-app", isNativeAppRuntime());
  applyNativeAppBranding();
  if ($("depositBtn")) $("depositBtn").hidden = isNativeAppRuntime();
  document.querySelectorAll("#splashMark, #authMark, #homeMark, #checkMark, #lockMark, #drawerMark").forEach((el) => {
    el.innerHTML = makeMark(el.id === "authMark" ? 112 : el.id === "checkMark" ? 54 : el.id === "drawerMark" ? 38 : 68);
  });

  setIcon("homeMenuBtn", ICONS.menu);
  setIcon("homeNotifIco", ICONS.bell);
  setIcon("notifModalHeadIco", ICONS.bell);
  setIcon("notifEmptyIco", ICONS.bell);
  setIcon("notifModalClose", ICONS.close);
  updateNotificationBadge();
  setIcon("authMenuBtn", ICONS.menu);
  setIcon("slideMenuClose", ICONS.close);
  setIcon("drawerHomeIco", ICONS.order);
  setIcon("drawerSvcIco", ICONS.layers);
  setIcon("drawerOrdersIco", ICONS.history);
  setIcon("drawerSyncIco", ICONS.refresh);
  setIcon("drawerSettingsIco", ICONS.gear);
  setIcon("drawerLangIco", ICONS.globe);
  setIcon("drawerUtilIco", ICONS.order);
  setIcon("drawerGuideIco", ICONS.spark);
  setIcon("drawerInstallIco", isIosBrowser() ? ICONS.apple : isAndroidBrowser() ? ICONS.android : ICONS.install);
  setIcon("drawerPrivacyIco", ICONS.lock);
  setIcon("drawerTermsIco", ICONS.info);
  setIcon("drawerLogoutIco", ICONS.logout);
  setIcon("openSettings", ICONS.gear);
  setIcon("authUserIco", ICONS.user);
  setIcon("authPassIco", ICONS.lock);
  setIcon("toggleAuthPass", ICONS.eye);
  setIcon("authOtpIco", ICONS.key);
  setIcon("regUserIco", ICONS.user);
  setIcon("regEmailIco", ICONS.mail);
  setIcon("regPassIco", ICONS.lock);
  setIcon("toggleRegPass", ICONS.eye);
  setIcon("regOtpIco", ICONS.key);
  setIcon("refreshWalletBtn", ICONS.refresh);
  setIcon("bannerIco", ICONS.alert);
  setIcon("bannerClose", ICONS.close);
  setIcon("histFabIco", ICONS.history);
  setIcon("pasteFabIco", ICONS.paste);
  setIcon("depositFabIco", ICONS.wallet);
  setIcon("shareResultBtn", ICONS.share);
  setIcon("backHome", ICONS.back);
  setIcon("histBack", ICONS.back);
  setIcon("syncOrdersBtn", ICONS.refresh);
  setIcon("setBack", ICONS.back);
  setIcon("privacySetIco", ICONS.lock);
  setIcon("faceIdSetIco", ICONS.faceId);
  setIcon("authFaceIdIco", ICONS.faceId);
  setIcon("legalPrivIco", ICONS.shieldCheck);
  setIcon("legalTermsIco", ICONS.info);
  setIcon("clearSetIco", ICONS.trash);
  setIcon("exportSetIco", ICONS.download);
  setIcon("closeSheet", ICONS.close);
  setIcon("accountClose", ICONS.close);
  setIcon("depositClose", ICONS.close);
  setIcon("accPhpChangeBtn", ICONS.changeKey);
  setIcon("accDhruChangeBtn", ICONS.changeKey);
  setAccountKeyEditMode(null);
  setIcon("deleteAccClose", ICONS.close);
  setIcon("localToolClose", ICONS.close);
  setIcon("legalClose", ICONS.close);
  setIcon("installClose", ICONS.close);
  setIcon("bulkResultClose", ICONS.close);
  $("camBtn").innerHTML = `${ICONS.camera}<span>${escapeHtml(t("btnCamera"))}</span>`;
  $("photoBtn").innerHTML = `${ICONS.photo}<span>${escapeHtml(t("btnPhoto"))}</span>`;

  if ("serviceWorker" in navigator && !ApiClient.isNativeCapacitor()) {
    navigator.serviceWorker
      .register("./sw.js")
      .then((reg) => {
        if (reg && typeof reg.update === "function") reg.update().catch(() => null);
      })
      .catch(() => null);
  }
  if (window.__deferredInstallPrompt && !state.installPrompt) {
    state.installPrompt = window.__deferredInstallPrompt;
  }

  particlePhone = createParticlePhone($("checkCanvas"));
  window.addEventListener("resize", () => particlePhone && particlePhone.resize());

  load();
  const prevBase = state.account.serverBase;
  state.account.serverBase = ApiClient.PRODUCTION_BASE;
  if (prevBase && prevBase !== ApiClient.PRODUCTION_BASE) {
    save();
  }

  startBackgroundSyncLoop();

  if (state.account.token) {
    $("bootLine").innerHTML = `<i class="pulse-dot" style="background:var(--green);box-shadow:0 0 8px var(--green)"></i> ${escapeHtml(t("bootCheckingSession"))}`;
    // SECURITY: Verify login session with server FIRST before ever showing Home.
    const meCheck = await ApiClient.me(state.account.serverBase, state.account.token).catch(() => null);
    if (isAuthInvalidResponse(meCheck)) {
      await forceSessionLogout(meCheck?.data?.code, meCheck?.data?.message);
      return;
    }
    if (meCheck && meCheck.data && meCheck.data.success && meCheck.data.user) {
      state.account.user = meCheck.data.user;
      restoreAccountCatalogCache();
      save();
    }
    $("bootLine").innerHTML = `<i class="pulse-dot" style="background:var(--green);box-shadow:0 0 8px var(--green)"></i> ${escapeHtml(t("bootSyncingAccount"))}`;
    const ok = await syncUserProfileAndServices({ force: true }).catch(() => false);
    if (!state.account.token || state.lastSyncStatus === 401 || state.lastSyncStatus === 403) {
      return;
    }
    const isOfflineFallback = !meCheck && Boolean(state.account.user && state.services.length > 0 && state.lastSyncStatus === 0);
    setTimeout(() => {
      if (state.account.token && (ok || isOfflineFallback)) {
        show("home");
        syncOrders(true);
        schedulePendingOrdersMonitor(1200);
      } else {
        forceSessionLogout("SESSION_INVALIDATED");
      }
      maybeAutoOpenInstallModal();
    }, 350);
  } else {
    $("bootLine").innerHTML = `<i class="pulse-dot"></i> ${escapeHtml(t("bootReadyAuth"))}`;
    setTimeout(() => {
      show("auth");
      maybeAutoOpenInstallModal();
    }, 650);
  }
}

let bgPriceSyncTimer = 0;
function startBackgroundSyncLoop() {
  clearInterval(bgPriceSyncTimer);
  bgPriceSyncTimer = setInterval(async () => {
    if (document.hidden || !state.account.token || state.checkingBusy || catalogBgSyncInFlight) return;
    catalogBgSyncInFlight = true;
    try {
      const ok = await syncUserProfileAndServices({ force: true }).catch(() => false);
      if (ok && state.account.token) {
        if ($("home").classList.contains("on")) paintHome();
        if ($("sheet").classList.contains("on")) renderCatalog();
        if ($("settings").classList.contains("on")) paintSettings();
      }
    } finally {
      catalogBgSyncInFlight = false;
    }
  }, 15000);
}

/* ---------------- DOM Listeners ---------------- */
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.__deferredInstallPrompt = e;
  state.installPrompt = e;
  paintAuth();
  paintHome();
  paintSettings();
  if ($("installModal") && $("installModal").classList.contains("on")) openInstallModal();
});

window.addEventListener("appinstalled", () => {
  clearDeferredInstallPrompt();
  if ($("installModal")) $("installModal").classList.remove("on");
  paintAuth();
  paintHome();
  paintSettings();
  showToast(t("toastInstalling"));
});

function toggleAppTheme() {
  const next = isDarkTheme() ? "light" : "dark";
  applyTheme(next);
  save();
  showToast(t(next === "light" ? "toastThemeLight" : "toastThemeDark"));
}
if ($("authThemeBtn")) $("authThemeBtn").onclick = toggleAppTheme;
if ($("quickTheme")) $("quickTheme").onclick = toggleAppTheme;
if ($("authLangBtn")) {
  $("authLangBtn").onclick = (e) => {
    e.stopPropagation();
    toggleLangMenu("authLangBtn", "authLangMenu");
  };
}
if ($("homeLangBtn")) {
  $("homeLangBtn").onclick = (e) => {
    e.stopPropagation();
    toggleLangMenu("homeLangBtn", "homeLangMenu");
  };
}
if ($("drawerLangBtn")) {
  $("drawerLangBtn").onclick = (e) => {
    e.stopPropagation();
    toggleLangMenu("drawerLangBtn", "drawerLangMenu");
  };
}
document.addEventListener("click", (e) => {
  if (!e.target || !e.target.closest || !e.target.closest(".lang-picker-wrap")) {
    closeLangMenus();
  }
});

if ($("authTourBtn")) {
  $("authTourBtn").onclick = () => {
    state.slide = 0;
    paintSlide();
    show("onboard");
  };
}

// Slide Menu Drawer (☰)
if ($("homeMenuBtn")) $("homeMenuBtn").onclick = openSlideMenu;
if ($("authMenuBtn")) $("authMenuBtn").onclick = openSlideMenu;
if ($("slideMenuClose")) $("slideMenuClose").onclick = closeSlideMenu;
if ($("slideMenuBg")) $("slideMenuBg").onclick = closeSlideMenu;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("slideMenu") && $("slideMenu").classList.contains("on")) {
    closeSlideMenu();
  }
});
if ($("slideMenu")) {
  let drawerSwipeX = 0;
  $("slideMenu").addEventListener("pointerdown", (e) => {
    drawerSwipeX = e.clientX;
  });
  $("slideMenu").addEventListener("pointerup", (e) => {
    if (e.clientX - drawerSwipeX < -48) closeSlideMenu();
  });
}
if ($("drawerAccountBtn")) {
  $("drawerAccountBtn").onclick = () => {
    closeSlideMenu();
    if (state.account.token && state.account.user) openAccountModal();
    else show("auth");
  };
}
if ($("drawerHomeBtn")) {
  $("drawerHomeBtn").onclick = () => {
    show(state.account.token ? "home" : "auth");
  };
}
if ($("drawerServicesBtn")) {
  $("drawerServicesBtn").onclick = () => {
    closeSlideMenu();
    if ($("openServices")) $("openServices").click();
  };
}
if ($("drawerOrdersBtn")) {
  $("drawerOrdersBtn").onclick = () => {
    state.tab = "live";
    state.histSearch = "";
    if ($("histSearch")) $("histSearch").value = "";
    show("history");
  };
}
if ($("drawerSyncBtn")) {
  $("drawerSyncBtn").onclick = async () => {
    closeSlideMenu();
    if ($("refreshWalletBtn")) $("refreshWalletBtn").click();
  };
}
if ($("drawerSettingsBtn")) {
  $("drawerSettingsBtn").onclick = () => show("settings");
}
if ($("drawerThemeBtn")) {
  $("drawerThemeBtn").onclick = () => {
    toggleAppTheme();
    paintSlideMenu();
  };
}
if ($("drawerUtilityBtn")) {
  $("drawerUtilityBtn").onclick = () => {
    closeSlideMenu();
    if (state.account.token && state.account.user) {
      show("home");
      return;
    }
    show("auth");
    if ($("authUser")) $("authUser").focus();
    showToast(t("toastSignInOrder"));
  };
}
if ($("drawerGuideBtn")) {
  $("drawerGuideBtn").onclick = () => {
    state.slide = 0;
    paintSlide();
    show("onboard");
  };
}
if ($("drawerInstallBtn")) {
  $("drawerInstallBtn").onclick = () => {
    closeSlideMenu();
    triggerInstallPrompt();
  };
}
if ($("drawerPrivacyBtn")) {
  $("drawerPrivacyBtn").onclick = () => {
    closeSlideMenu();
    openLegalModal("privacy");
  };
}
if ($("drawerTermsBtn")) {
  $("drawerTermsBtn").onclick = () => {
    closeSlideMenu();
    openLegalModal("terms");
  };
}
if ($("drawerLogoutBtn")) {
  $("drawerLogoutBtn").onclick = () => {
    closeSlideMenu();
    performSignOutAndWipe(false);
  };
}

$("skipOnboard").onclick = (e) => {
  e.stopPropagation();
  show(state.account.token ? "home" : "auth");
};

$("authLocalToolBtn").onclick = () => {
  renderLocalTool($("localToolInput").value);
  $("localToolModal").classList.add("on");
};
$("localToolInput").oninput = () => renderLocalTool($("localToolInput").value);
$("localToolClose").onclick = $("localToolDoneBtn").onclick = () => $("localToolModal").classList.remove("on");

$("authPrivacyBtn").onclick = $("settingsPrivacyBtn").onclick = () => openLegalModal("privacy");
$("authTermsBtn").onclick = $("settingsTermsBtn").onclick = () => openLegalModal("terms");
$("legalClose").onclick = $("legalOkBtn").onclick = () => $("legalModal").classList.remove("on");

$("toggleAuthPass").onclick = () => {
  const inp = $("authPass");
  const showPass = inp.type === "password";
  inp.type = showPass ? "text" : "password";
  setIcon("toggleAuthPass", showPass ? ICONS.eyeOff : ICONS.eye);
};

$("toggleRegPass").onclick = () => {
  const inp = $("regPass");
  const showPass = inp.type === "password";
  inp.type = showPass ? "text" : "password";
  setIcon("toggleRegPass", showPass ? ICONS.eyeOff : ICONS.eye);
};

$("authModeLoginBtn").onclick = () => setAuthMode("login");
$("authModeRegBtn").onclick = () => setAuthMode("register");
$("regEditEmailBtn").onclick = () => {
  state.account.regPendingEmail = "";
  const msg = $("authMsg");
  if (msg) {
    msg.className = "auth-msg";
    msg.textContent = "";
  }
  paintAuth();
  if ($("regEmail")) $("regEmail").focus();
};
$("regResendBtn").onclick = resendRegisterOtp;

$("authSubmit").onclick = handleAuthSubmit;
if ($("authFaceIdBtn")) $("authFaceIdBtn").onclick = handleFaceIdLogin;
[$("authPass"), $("authOtp"), $("regUser"), $("regEmail"), $("regPass"), $("regOtp")].forEach((el) => {
  if (!el) return;
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleAuthSubmit();
  });
});

$("authInstallBtn").onclick = triggerInstallPrompt;
if ($("installAppCard")) $("installAppCard").onclick = openInstallModal;
$("installClose").onclick = $("installOkBtn").onclick = () => $("installModal").classList.remove("on");
$("installNowBtn").onclick = triggerInstallPrompt;

if ($("modeSingleBtn")) {
  $("modeSingleBtn").onclick = () => {
    state.inputMode = "single";
    paintHome();
  };
}
if ($("modeBulkBtn")) {
  $("modeBulkBtn").onclick = () => {
    state.inputMode = "bulk";
    paintHome();
    if ($("bulkImeiInput")) $("bulkImeiInput").focus();
  };
}
if ($("bulkImeiInput")) {
  $("bulkImeiInput").addEventListener("input", (e) => {
    state.bulkIdentifiersText = e.target.value;
    paintHome();
  });
}
if ($("bulkPasteBtn")) {
  $("bulkPasteBtn").onclick = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        state.bulkIdentifiersText = state.bulkIdentifiersText
          ? `${state.bulkIdentifiersText.replace(/\s+$/, "")}\n${txt.trim()}`
          : txt.trim();
        paintHome();
      }
    } catch (e) {
      if ($("bulkImeiInput")) $("bulkImeiInput").focus();
    }
  };
}
if ($("bulkClearBtn")) {
  $("bulkClearBtn").onclick = () => {
    state.bulkIdentifiersText = "";
    paintHome();
  };
}
if ($("bulkResultClose")) {
  $("bulkResultClose").onclick = () => $("bulkResultModal").classList.remove("on");
}
if ($("bulkCopyBtn")) {
  $("bulkCopyBtn").onclick = async () => {
    const text = lastBulkResults
      .map((r) => `${r.id}\t${r.ok ? r.statusText : r.error}${r.reportText ? `\n${r.reportText}` : ""}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast(t("bulkCopiedToast"));
    } catch (e) {}
  };
}
if ($("bulkViewOrdersBtn")) {
  $("bulkViewOrdersBtn").onclick = () => {
    if ($("bulkResultModal")) $("bulkResultModal").classList.remove("on");
    openHistory();
  };
}

// Onboarding gestures
let swipeStartY = 0;
let swipeStartX = 0;
let didSwipe = false;
$("phoneStage").addEventListener("pointerdown", (e) => {
  swipeStartY = e.clientY;
  swipeStartX = e.clientX;
  didSwipe = false;
});
$("phoneStage").addEventListener("pointerup", (e) => {
  const dy = e.clientY - swipeStartY;
  const dx = e.clientX - swipeStartX;
  if (Math.abs(dy) > 36 || Math.abs(dx) > 36) {
    didSwipe = true;
    if (dy < -36 || dx < -36) nextSlide();
    else prevSlide();
  }
});
$("onboard").addEventListener("click", (e) => {
  if (didSwipe) {
    didSwipe = false;
    return;
  }
  if (e.target.closest("#skipOnboard, #dots")) return;
  nextSlide();
});

// Close modal on backdrop click
document.querySelectorAll(".modal-bg").forEach((bg) => {
  bg.addEventListener("click", (e) => {
    if (e.target !== bg) return;
    if (bg.id === "accountModal") closeAccountModal();
    else if (bg.id === "depositModal") closeDepositModal();
    else bg.classList.remove("on");
  });
});

// Home Actions
$("walletStrip").onclick = (e) => {
  if (e.target.closest("#refreshWalletBtn")) return;
  openAccountModal();
};
$("walletStrip").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openAccountModal();
  }
});
$("accountCard").onclick = openAccountModal;
$("accountClose").onclick = closeAccountModal;
if ($("homeNotifBtn")) $("homeNotifBtn").onclick = openNotificationsModal;
if ($("notifModalClose")) $("notifModalClose").onclick = closeNotificationsModal;
if ($("notifMarkAllBtn")) $("notifMarkAllBtn").onclick = markAllNotificationsRead;
if ($("notifModal")) {
  $("notifModal").addEventListener("click", (e) => {
    if (e.target === $("notifModal")) closeNotificationsModal();
  });
}
if ($("depositBtn")) $("depositBtn").onclick = openDepositModal;
if ($("depositClose")) $("depositClose").onclick = closeDepositModal;
if ($("depositPresets")) {
  $("depositPresets").querySelectorAll("[data-amt]").forEach((btn) => {
    btn.onclick = () => {
      const amt = btn.dataset.amt || "";
      if ($("depositAmountInput")) $("depositAmountInput").value = amt;
      $("depositPresets").querySelectorAll("[data-amt]").forEach((b) => b.classList.toggle("on", b === btn));
      if ($("depositFormErr")) $("depositFormErr").hidden = true;
      updateDepositLimitHint(selectedGatewayObj());
    };
  });
}
if ($("depositAmountInput")) {
  $("depositAmountInput").addEventListener("input", () => {
    const val = $("depositAmountInput").value.trim();
    if ($("depositPresets")) {
      $("depositPresets").querySelectorAll("[data-amt]").forEach((b) => b.classList.toggle("on", b.dataset.amt === val));
    }
    if ($("depositFormErr")) $("depositFormErr").hidden = true;
    updateDepositLimitHint(selectedGatewayObj());
  });
  $("depositAmountInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleCreateDeposit();
  });
}
if ($("depositCreateBtn")) $("depositCreateBtn").onclick = handleCreateDeposit;
if ($("depositCheckBtn")) $("depositCheckBtn").onclick = () => pollDepositStatus(true);
if ($("depositNewBtn")) $("depositNewBtn").onclick = resetDepositToForm;
$("accountDeleteBtn").onclick = () => {
  const uname = (state.account.user && state.account.user.username) || "account";
  $("accountModal").classList.remove("on");
  if ($("delModalDesc")) $("delModalDesc").textContent = t("delModalDesc", { user: uname });
  if ($("deleteConfirmPass")) $("deleteConfirmPass").value = "";
  if ($("deleteAccMsg")) {
    $("deleteAccMsg").className = "auth-msg";
    $("deleteAccMsg").textContent = "";
  }
  $("deleteAccountModal").classList.add("on");
};
$("deleteAccClose").onclick = $("cancelDeleteBtn").onclick = () => $("deleteAccountModal").classList.remove("on");
$("confirmEraseOnlyBtn").onclick = () => performSignOutAndWipe(true);
if ($("confirmDeleteAccountBtn")) {
  $("confirmDeleteAccountBtn").onclick = async () => {
    const btn = $("confirmDeleteAccountBtn");
    const msg = $("deleteAccMsg");
    const password = ($("deleteConfirmPass") && $("deleteConfirmPass").value.trim()) || "";
    const uname = (state.account.user && state.account.user.username) || "account";
    const token = state.account.token;
    const serverBase = state.account.serverBase;
    if (msg) {
      msg.className = "auth-msg";
      msg.textContent = "";
    }
    btn.disabled = true;
    btn.textContent = t("btnDeletingAccount");
    try {
      const resp = await ApiClient.requestAccountDeletion(serverBase, {
        token,
        username: uname,
        password,
        confirm: true,
      }).catch(() => ({ status: 0, data: null }));
      const data = (resp && resp.data) || {};
      if (resp && (resp.status === 400 || resp.status === 403 || resp.status === 422) && data && data.message && !data.success) {
        if (msg) {
          msg.className = "auth-msg err";
          msg.textContent = localizeMsg(data.message);
        }
        return;
      }
      if (resp && resp.status < 400 && data && data.success) {
        const note = localizeMsg(data.message) || t("toastAccountDeleted");
        await performSignOutAndWipe(true, { skipLogout: true, authNotice: note, toastText: t("toastAccountDeleted") });
        return;
      }
      const refCode = `DEL-${Date.now().toString(36).toUpperCase().slice(-6)}`;
      const queuedNote = t("toastAccountClosureQueued", { user: uname, ref: refCode });
      await performSignOutAndWipe(true, { authNotice: queuedNote, toastText: queuedNote });
    } finally {
      btn.disabled = false;
      btn.textContent = t("btnReqServerDelete");
    }
  };
}

$("refreshWalletBtn").onclick = $("accountRefreshBtn").onclick = async () => {
  if (!state.account.token) {
    show("auth");
    return;
  }
  const btn = $("refreshWalletBtn");
  btn.classList.add("spinning");
  try {
    const ok = await syncUserProfileAndServices({ force: true });
    if (!ok && state.lastSyncStatus === 401) {
      state.account.token = "";
      save();
      $("accountModal").classList.remove("on");
      show("auth");
      showToast(t("toastSessionExpired"));
      return;
    }
    paintHome();
    if ($("accountModal").classList.contains("on")) paintAccountModalFields();
    if ($("settings").classList.contains("on")) paintSettings();
    showToast(ok ? t("toastSyncedCredit", { bal: formatCredit(userBalanceNum()) }) : t("toastSyncQueued"));
  } catch (e) {
    showToast(t("toastRefreshFail"));
  } finally {
    btn.classList.remove("spinning");
  }
};

$("accountLogoutBtn").onclick = () => performSignOutAndWipe(false);
if ($("accPhpCopyBtn")) {
  $("accPhpCopyBtn").onclick = () => {
    const val = ($("accPhpKeyInput") && $("accPhpKeyInput").value.trim()) || "";
    if (val) copyDepositValue(val);
  };
}
if ($("accDhruCopyBtn")) {
  $("accDhruCopyBtn").onclick = () => {
    const val = ($("accDhruKeyInput") && $("accDhruKeyInput").value.trim()) || "";
    if (val) copyDepositValue(val);
  };
}
if ($("accPhpChangeBtn")) {
  $("accPhpChangeBtn").onclick = () => {
    if (activeKeyEditTarget === "php") {
      paintAccountModalFields(false);
      setAccountKeyEditMode(null);
    } else {
      paintAccountModalFields(false);
      setAccountKeyEditMode("php");
    }
  };
}
if ($("accDhruChangeBtn")) {
  $("accDhruChangeBtn").onclick = () => {
    if (activeKeyEditTarget === "dhru") {
      paintAccountModalFields(false);
      setAccountKeyEditMode(null);
    } else {
      paintAccountModalFields(false);
      setAccountKeyEditMode("dhru");
    }
  };
}
if ($("accCancelKeysBtn")) {
  $("accCancelKeysBtn").onclick = () => {
    paintAccountModalFields(false);
    setAccountKeyEditMode(null);
  };
}
if ($("accSaveKeysBtn")) {
  $("accSaveKeysBtn").onclick = async () => {
    const phpVal = ($("accPhpKeyInput") && $("accPhpKeyInput").value.trim()) || "";
    const dhruVal = ($("accDhruKeyInput") && $("accDhruKeyInput").value.trim()) || "";
    const autoPhp = (state.account.user && (state.account.user.php_api_key || state.account.user.api_key)) || "";
    const autoDhru = (state.account.user && state.account.user.dhru_api_key) || "";
    state.account.phpApiKey = phpVal && phpVal !== autoPhp ? phpVal : "";
    state.account.dhruApiKey = dhruVal && dhruVal !== autoDhru ? dhruVal : "";
    save();
    setAccountKeyEditMode(null);
    $("accSaveKeysBtn").disabled = true;
    try {
      const ok = await syncUserProfileAndServices();
      if (ok) {
        paintHome();
        paintAccountModalFields(false);
        paintSettings();
        showToast(t("toastKeysSaved", { count: state.services.length }));
      } else {
        showToast(t("toastKeysRetry"));
      }
    } finally {
      $("accSaveKeysBtn").disabled = false;
    }
  };
}

$("bannerClose").onclick = () => setBanner("");
if ($("bannerAct")) {
  $("bannerAct").onclick = () => {
    if (typeof bannerActionHandler === "function") bannerActionHandler();
  };
}
$("openServices").onclick = () => {
  $("filter").value = "";
  const needsSync = state.services.length === 0 || Date.now() - state.lastSvcSyncAt > 2000;
  if (!catalogBgSyncInFlight && state.account.token && needsSync) {
    catalogBgSyncInFlight = true;
    renderCatalog();
    $("sheet").classList.add("on");
    requestAnimationFrame(syncCatTabsScrollNav);
    syncUserProfileAndServices({ force: true })
      .then((ok) => {
        if (ok) paintHome();
      })
      .catch(() => null)
      .finally(() => {
        catalogBgSyncInFlight = false;
        if ($("sheet").classList.contains("on")) renderCatalog();
      });
    return;
  }
  renderCatalog();
  $("sheet").classList.add("on");
  requestAnimationFrame(syncCatTabsScrollNav);
};
$("closeSheet").onclick = () => $("sheet").classList.remove("on");
$("sheet").addEventListener("click", (e) => {
  if (e.target === $("sheet")) $("sheet").classList.remove("on");
});
$("filter").oninput = renderCatalog;

$("checkBtn").onclick = runCheck;
$("camBtn").onclick = openCamera;
if ($("captureScanBtn")) $("captureScanBtn").onclick = captureCameraFrame;
$("closeScan").onclick = closeCamera;
$("photoBtn").onclick = () => $("photoFile").click();
$("photoFile").onchange = async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (!Scanner || typeof Scanner.scanImage !== "function") {
    setBanner(t("errImgScanner"));
    return;
  }
  const photoBtn = $("photoBtn");
  photoBtn.classList.add("scanning");
  photoBtn.disabled = true;
  photoBtn.innerHTML = `${ICONS.spinner}<span>${escapeHtml(t("readingImg"))}</span>`;
  try {
    const res = await Scanner.scanImage(file, {
      preferKind: getScannerPreferKind(),
      onStage: (stage) => {
        photoBtn.innerHTML = `${ICONS.spinner}<span>${escapeHtml(stage === "ocr" ? t("readingOcr") : t("readingBarcode"))}</span>`;
      },
    });
    if (!applyScanResult(res)) {
      renderScanCandidates([]);
      setBanner(t("noBarcodePhoto"));
      return;
    }
  } catch (err) {
    console.error("Photo scan error:", err);
    setBanner(t("errReadImg"));
  } finally {
    photoBtn.disabled = false;
    photoBtn.classList.remove("scanning");
    photoBtn.innerHTML = `${ICONS.photo}<span>${escapeHtml(t("btnPhoto"))}</span>`;
  }
};

// Manual Report Paste / Reparse Utility
$("quickPasteBtn").onclick = async () => {
  const svc = currentService();
  let clip = "";
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      clip = (await navigator.clipboard.readText()).trim();
    }
  } catch (e) {}

  const h = {
    id: String(Date.now()),
    serviceId: svc.id,
    service: svc.name,
    price: 0,
    identifier: rawId() || "353551774800341",
    status: clip && clip.includes(":") ? "saved" : "pending",
    at: Date.now(),
    report: clip && clip.includes(":") ? clip : "",
  };
  if (h.report) {
    state.history.unshift(h);
    save();
    showToast(t("toastParsedClip"));
  }
  showHandoff(h);
};

// Result actions
$("backHome").onclick = () => show("home");
$("shareResultBtn").onclick = () => {
  if ($("savePngBtn")) $("savePngBtn").click();
  else showToast(t("toastWaitExportPng"));
};
$("pasteClipBtn").onclick = async () => {
  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) {
      showToast(t("toastClipEmpty"));
      return;
    }
    $("pasteBox").value = text;
    $("saveReport").click();
  } catch (e) {
    $("pasteBox").focus();
    showToast(t("toastPasteManual"));
  }
};
$("saveReport").onclick = () => {
  const text = $("pasteBox").value.trim();
  if (!state.handoff) return;
  if (!text) {
    $("pasteBox").focus();
    return;
  }
  const h = state.history.find((x) => x.id === state.handoff.id) || state.handoff;
  h.report = text;
  h.status = "saved";
  h.sample = false;
  if (!state.history.includes(h)) state.history.unshift(h);
  state.showRawDrawer = false;
  save();
  showHandoff(h);
  showToast(t("toastResultSaved"));
};

// History & Settings
$("openHistory").onclick = () => {
  state.tab = "live";
  state.histSearch = "";
  $("histSearch").value = "";
  show("history");
};
$("histBack").onclick = () => show("home");
$("syncOrdersBtn").onclick = () => syncOrders(false);
$("tabLiveOrders").onclick = () => {
  state.tab = "live";
  paintHistory();
};
$("tabLocalSaved").onclick = () => {
  state.tab = "saved";
  paintHistory();
};
$("histSearch").oninput = () => {
  state.histSearch = $("histSearch").value;
  paintHistory();
};
if ($("openSettings")) $("openSettings").onclick = () => show("settings");
$("setBack").onclick = () => show("home");
if ($("faceIdSwitch")) {
  $("faceIdSwitch").onclick = async () => {
    if (!Biometric) {
      showToast(t("toastFaceIdBrowserErr"));
      return;
    }
    const meta = Biometric.getMeta();
    if (meta && meta.enabled) {
      await Biometric.disable({
        apiClient: ApiClient,
        serverBase: state.account.serverBase,
        token: state.account.token,
      });
      paintSettings();
      paintAuth();
      showToast(t("toastFaceIdDisabled"));
      return;
    }
    if (!state.account.token || !state.account.user) {
      show("auth");
      showToast(t("toastFaceIdSignInFirst"));
      return;
    }
    try {
      await Biometric.enroll({
        apiClient: ApiClient,
        serverBase: state.account.serverBase,
        token: state.account.token,
        username: state.account.user.username,
        password: sessionPassForBio,
      });
      paintSettings();
      paintAuth();
      showToast(t("toastFaceIdEnabled", { user: state.account.user.username }));
    } catch (err) {
      console.error("Face ID enroll error:", err);
      showToast((err && err.message) || t("toastFaceIdDeviceErr"));
    }
  };
}
$("privacySwitch").onclick = () => {
  state.privacy = !state.privacy;
  save();
  paintSettings();
};
$("clearHist").onclick = () => {
  state.history = [];
  save();
  paintSettings();
  showToast(t("toastClearedCards"));
};
$("exportHistBtn").onclick = async () => {
  const blob = new Blob([JSON.stringify({ liveOrders: state.liveOrders, savedCards: state.history }, null, 2)], { type: "application/json" });
  await shareOrDownloadBlob({
    blob,
    fileName: "gsmunlock247-history.json",
    title: "GsmUnlock247 History",
    toastKey: "toastExportedJson",
  });
};

async function refreshOnResume() {
  if (document.hidden || !state.account.token) return;
  // SECURITY: Always verify login/password validity immediately on app resume
  const sessionOk = await verifyActiveSessionNow();
  if (!sessionOk || !state.account.token) return;

  if ($("depositModal") && $("depositModal").classList.contains("on") && activeDepositOrder && !activeDepositOrder.paid && !activeDepositOrder.cancelled) {
    pollDepositStatus(false);
    if (!depositStreamCtrl) startDepositRealtimeWatch();
  }
  if (state.history.some(isOrderPending)) {
    schedulePendingOrdersMonitor(600);
  }
  if (catalogBgSyncInFlight || Date.now() - state.lastSvcSyncAt <= 2000) return;
  catalogBgSyncInFlight = true;
  try {
    const ok = await syncUserProfileAndServices({ force: true });
    if (ok && state.account.token) {
      if ($("home").classList.contains("on")) paintHome();
      if ($("sheet").classList.contains("on")) renderCatalog();
      if ($("settings").classList.contains("on")) paintSettings();
    }
  } catch (e) {
  } finally {
    catalogBgSyncInFlight = false;
  }
}

document.addEventListener("visibilitychange", () => {
  $("privacy").classList.toggle("on", state.privacy && document.hidden);
  if (!document.hidden) refreshOnResume();
});
window.addEventListener("focus", refreshOnResume);
window.addEventListener("online", refreshOnResume);
if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App && typeof window.Capacitor.Plugins.App.addListener === "function") {
  window.Capacitor.Plugins.App.addListener("appStateChange", (st) => {
    if (st && st.isActive) refreshOnResume();
  });
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (state.theme === "system") applyTheme("system");
});

boot();
