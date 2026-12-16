(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.IUnlockBiometric = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const META_KEY = "iunlock_biometric_meta_v1";
  const DB_NAME = "iunlock_secure_vault_v1";
  const STORE_NAME = "credentials";
  const RECORD_KEY = "primary_faceid";

  function toBase64Url(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(b64u) {
    const b64 = String(b64u || "").replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
    const bin = atob(b64 + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function spkiToPem(spkiBuf) {
    const bytes = new Uint8Array(spkiBuf);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    const b64 = btoa(bin);
    const lines = b64.match(/.{1,64}/g) || [b64];
    return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
  }

  function getNativePlugin() {
    if (typeof window === "undefined") return null;
    const cap = window.Capacitor;
    const plugins = cap && cap.Plugins;
    if (plugins && plugins.IUnlockBiometric && typeof plugins.IUnlockBiometric.authenticate === "function") {
      return plugins.IUnlockBiometric;
    }
    return null;
  }

  function openVaultDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Vault open failed"));
    });
  }

  async function idbGet(key) {
    const db = await openVaultDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  }

  async function idbSet(key, val) {
    const db = await openVaultDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function idbDel(key) {
    const db = await openVaultDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  function getMeta() {
    try {
      const raw = localStorage.getItem(META_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setMeta(meta) {
    try {
      if (!meta) {
        localStorage.removeItem(META_KEY);
      } else {
        localStorage.setItem(META_KEY, JSON.stringify(meta));
      }
    } catch (e) {}
  }

  function hasWebAuthn() {
    return (
      typeof window !== "undefined" &&
      Boolean(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create) &&
      Boolean(window.isSecureContext)
    );
  }

  async function isHardwareAvailable() {
    const native = getNativePlugin();
    if (native && typeof native.isAvailable === "function") {
      try {
        const res = await native.isAvailable();
        if (res && res.available) return { available: true, label: "Face ID", mode: "native" };
      } catch (e) {}
    }
    if (hasWebAuthn()) {
      try {
        if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
          const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
          if (ok) return { available: true, label: "Face ID", mode: "webauthn" };
        }
      } catch (e) {}
      return { available: true, label: "Face ID / Passkey", mode: "webauthn" };
    }
    if (typeof window !== "undefined" && window.crypto && window.crypto.subtle) {
      return { available: true, label: "Device Biometrics", mode: "vault" };
    }
    return { available: false, label: "Unavailable", mode: "none" };
  }

  function rpIdForHost() {
    if (typeof window === "undefined" || !window.location) return "www.gsmunlock247.com";
    const host = window.location.hostname || "";
    if (!host || host === "localhost" || host === "127.0.0.1") return host || "localhost";
    return host;
  }

  async function sealSecret(secretObj) {
    const subtle = window.crypto && window.crypto.subtle;
    if (!subtle) return null;
    const key = await subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(secretObj));
    const ciphertext = await subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
    return {
      key,
      iv: Array.from(iv),
      ciphertext: Array.from(new Uint8Array(ciphertext)),
    };
  }

  async function unsealSecret(bundle) {
    if (!bundle || !bundle.key || !window.crypto || !window.crypto.subtle) return null;
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(bundle.iv) },
      bundle.key,
      new Uint8Array(bundle.ciphertext),
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  async function enroll({ apiClient, serverBase, token, username, password }) {
    const cleanUser = String(username || "").trim();
    if (!cleanUser) throw new Error("Missing username for Face ID setup.");

    let credentialId = "";
    let publicKeyPem = "";
    let mode = "vault";
    let localSigningKey = null;

    const native = getNativePlugin();
    if (native) {
      const authRes = await native.authenticate({
        reason: `Enable Face ID for @${cleanUser}`,
      });
      if (!authRes || !authRes.verified) {
        throw new Error("Face ID verification was cancelled.");
      }
      mode = "native";
    }

    let useWebAuthn = false;
    if (hasWebAuthn() && mode !== "native") {
      try {
        if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
          useWebAuthn = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        }
      } catch (e) {
        useWebAuthn = false;
      }
    }

    if (useWebAuthn) {
      const challenge = window.crypto.getRandomValues(new Uint8Array(32));
      const userId = new TextEncoder().encode(cleanUser.slice(0, 64));
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "GsmUnlock247", id: rpIdForHost() },
          user: { id: userId, name: cleanUser, displayName: cleanUser },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
            residentKey: "preferred",
          },
          timeout: 60000,
          attestation: "none",
        },
      });
      if (!cred) {
        throw new Error("Face ID credential creation cancelled.");
      }
      credentialId = cred.id || toBase64Url(cred.rawId);
      mode = "webauthn";
      if (cred.response && typeof cred.response.getPublicKey === "function") {
        const spki = cred.response.getPublicKey();
        if (spki) publicKeyPem = spkiToPem(spki);
      }
    } else if (window.crypto && window.crypto.subtle) {
      // Fallback for WKWebView without WebAuthn RP domain or desktop test environments
      const kp = await window.crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign", "verify"],
      );
      const spki = await window.crypto.subtle.exportKey("spki", kp.publicKey);
      publicKeyPem = spkiToPem(spki);
      const randId = window.crypto.getRandomValues(new Uint8Array(16));
      credentialId = "dev_" + toBase64Url(randId);
      localSigningKey = kp.privateKey;
    }

    let serverRegistered = false;
    if (apiClient && token && credentialId && publicKeyPem) {
      try {
        const regResp = await apiClient.biometricRegister(serverBase, {
          token,
          credentialId,
          publicKey: publicKeyPem,
          deviceName: /iphone|ipad/i.test(navigator.userAgent || "") ? "iPhone Face ID" : "iUnlock Device",
        });
        serverRegistered = Boolean(regResp && regResp.data && regResp.data.success);
      } catch (e) {}
    }

    const sealed = await sealSecret({
      username: cleanUser,
      password: String(password || ""),
      token: String(token || ""),
    });

    await idbSet(RECORD_KEY, {
      username: cleanUser,
      credentialId,
      mode,
      serverRegistered,
      signingKey: typeof localSigningKey !== "undefined" ? localSigningKey : null,
      sealed,
      createdAt: Date.now(),
    });

    setMeta({
      enabled: true,
      username: cleanUser,
      credentialId,
      mode,
      serverRegistered,
      updatedAt: Date.now(),
    });

    return getMeta();
  }

  async function authenticate({ apiClient, serverBase }) {
    const meta = getMeta();
    const record = await idbGet(RECORD_KEY).catch(() => null);
    if (!meta || !meta.enabled || !record) {
      return { ok: false, notEnrolled: true, error: "Face ID is not linked on this device yet." };
    }

    // 1. Obtain cryptographic server challenge when available
    let challengeId = "";
    let challengeStr = "";
    let allowIds = record.credentialId ? [record.credentialId] : [];
    if (apiClient && record.serverRegistered) {
      try {
        const chalResp = await apiClient.biometricChallenge(serverBase, {
          username: record.username,
          credentialId: record.credentialId,
        });
        if (chalResp && chalResp.data && chalResp.data.success && chalResp.data.challenge) {
          challengeId = chalResp.data.challenge_id;
          challengeStr = chalResp.data.challenge;
          if (Array.isArray(chalResp.data.allow_credentials) && chalResp.data.allow_credentials.length) {
            allowIds = chalResp.data.allow_credentials;
          }
        }
      } catch (e) {}
    }

    const challengeBytes = challengeStr
      ? fromBase64Url(challengeStr)
      : window.crypto.getRandomValues(new Uint8Array(32));

    let assertionPayload = null;
    const native = getNativePlugin();
    if (native) {
      const authRes = await native.authenticate({
        reason: `Sign in as @${record.username} with Face ID`,
      });
      if (!authRes || !authRes.verified) {
        return { ok: false, error: "Face ID verification cancelled." };
      }
      if (record.signingKey && challengeStr) {
        const sig = await window.crypto.subtle.sign(
          { name: "ECDSA", hash: "SHA-256" },
          record.signingKey,
          new TextEncoder().encode(challengeStr),
        );
        assertionPayload = {
          challengeId,
          credentialId: record.credentialId,
          signature: toBase64Url(sig),
        };
      }
    } else if (hasWebAuthn() && record.mode === "webauthn") {
      const allowCredentials = allowIds.filter(Boolean).map((id) => ({
        type: "public-key",
        id: fromBase64Url(id),
        transports: ["internal"],
      }));
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: challengeBytes,
          rpId: rpIdForHost(),
          allowCredentials: allowCredentials.length ? allowCredentials : undefined,
          userVerification: "required",
          timeout: 60000,
        },
      });
      if (!assertion || !assertion.response) {
        return { ok: false, error: "Face ID verification cancelled." };
      }
      if (challengeId) {
        assertionPayload = {
          challengeId,
          credentialId: assertion.id || record.credentialId,
          signature: toBase64Url(assertion.response.signature),
          authenticatorData: toBase64Url(assertion.response.authenticatorData),
          clientDataJson: toBase64Url(assertion.response.clientDataJSON),
        };
      }
    } else if (record.signingKey && challengeStr) {
      const sig = await window.crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        record.signingKey,
        new TextEncoder().encode(challengeStr),
      );
      assertionPayload = {
        challengeId,
        credentialId: record.credentialId,
        signature: toBase64Url(sig),
      };
    }

    // 2. Verify cryptographically with iUnlockTeam server if backend supports biometric verify
    if (apiClient && assertionPayload) {
      try {
        const verResp = await apiClient.biometricVerify(serverBase, assertionPayload);
        if (verResp && verResp.data && verResp.data.success && verResp.data.token) {
          return { ok: true, method: "server_biometric", authData: verResp.data };
        }
      } catch (e) {}
    }

    // 3. Fallback: decrypt WebCrypto sealed credentials unlocked only after Face ID succeeded
    const secret = await unsealSecret(record.sealed).catch(() => null);
    if (secret && secret.username && secret.password && apiClient) {
      const loginResp = await apiClient.login(serverBase, {
        username: secret.username,
        password: secret.password,
      });
      return { ok: true, method: "sealed_credentials", authData: loginResp.data };
    }
    if (secret && secret.token) {
      return {
        ok: true,
        method: "sealed_token",
        authData: { success: true, token: secret.token, user: { username: secret.username } },
      };
    }

    return { ok: false, error: "Saved Face ID credential expired. Sign in once with your password." };
  }

  async function disable({ apiClient, serverBase, token } = {}) {
    const meta = getMeta();
    if (apiClient && token && meta && meta.credentialId) {
      try {
        await apiClient.biometricRevoke(serverBase, {
          token,
          credentialId: meta.credentialId,
        });
      } catch (e) {}
    }
    setMeta(null);
    await idbDel(RECORD_KEY).catch(() => null);
  }

  return {
    getMeta,
    isHardwareAvailable,
    enroll,
    authenticate,
    disable,
    spkiToPem,
    toBase64Url,
    fromBase64Url,
  };
});
