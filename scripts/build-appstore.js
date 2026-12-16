const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const DIST_DIR = path.join(ROOT, "dist");
const APP_ICON_DIR = path.join(ROOT, "ios", "App", "App", "Assets.xcassets", "AppIcon.appiconset");
const INFO_PLIST = path.join(ROOT, "ios", "App", "App", "Info.plist");
const PRIVACY_MANIFEST = path.join(ROOT, "ios", "App", "App", "PrivacyInfo.xcprivacy");

function copyDirClean(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirClean(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function readPngColorType(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8).toString("hex");
  if (sig !== "89504e470d0a1a0a") {
    throw new Error(`Invalid PNG header: ${filePath}`);
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  return { width, height, colorType };
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function assertAppStoreCompliance() {
  const errors = [];

  if (!fs.existsSync(INFO_PLIST)) errors.push("Missing ios/App/App/Info.plist");
  if (!fs.existsSync(PRIVACY_MANIFEST)) errors.push("Missing ios/App/App/PrivacyInfo.xcprivacy");

  const icon1024 = path.join(APP_ICON_DIR, "AppIcon-1024.png");
  if (!fs.existsSync(icon1024)) {
    errors.push("Missing AppIcon-1024.png");
  } else {
    const meta = readPngColorType(icon1024);
    if (meta.width !== 1024 || meta.height !== 1024) {
      errors.push(`AppIcon-1024.png must be 1024x1024 (got ${meta.width}x${meta.height})`);
    }
    if (meta.colorType !== 2) {
      errors.push(`AppIcon-1024.png must be opaque 24-bit RGB without alpha (colorType 2, got ${meta.colorType})`);
    }
  }

  for (const file of walkFiles(APP_ICON_DIR)) {
    if (!file.endsWith(".png")) continue;
    const meta = readPngColorType(file);
    if (meta.colorType !== 2) {
      errors.push(`${path.basename(file)} must have colorType 2 (no alpha channel for App Store ITMS-90717)`);
    }
  }

  const plistText = fs.existsSync(INFO_PLIST) ? fs.readFileSync(INFO_PLIST, "utf8") : "";
  for (const key of [
    "NSCameraUsageDescription",
    "NSFaceIDUsageDescription",
    "NSPhotoLibraryAddUsageDescription",
    "ITSAppUsesNonExemptEncryption",
  ]) {
    if (plistText && !plistText.includes(key)) {
      errors.push(`Info.plist missing required compliance key: ${key}`);
    }
  }

  const forbiddenPatterns = [
    { re: /client\/deposit/i, msg: "External deposit/top-up checkout link (Apple Guideline 3.1.1)" },
    { re: /mailto:/i, msg: "External mailto redirect for support/account deletion (Apple Guideline 5.1.1(v))" },
    { re: /Local XAMPP/i, msg: "Development server label (Apple Guideline 2.1/2.5)" },
    { re: /69 Check/i, msg: "Legacy app branding" },
    { re: /C69(?:Identifier|ReportParser|Effects)/, msg: "Legacy internal namespace" },
  ];

  for (const file of walkFiles(DIST_DIR)) {
    if (!/\.(html|js|css|json|webmanifest)$/.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const rule of forbiddenPatterns) {
      if (rule.re.test(text)) {
        errors.push(`${path.relative(ROOT, file)}: forbidden pattern -> ${rule.msg}`);
      }
    }
  }

  if (errors.length) {
    throw new Error("App Store compliance check failed:\n- " + errors.join("\n- "));
  }
}

function build() {
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  copyDirClean(PUBLIC_DIR, DIST_DIR);
  assertAppStoreCompliance();
  const count = walkFiles(DIST_DIR).length;
  console.log(`Built dist/ (${count} files) and verified Apple App Store compliance (0 violations).`);
}

if (require.main === module) {
  build();
}

module.exports = { build, assertAppStoreCompliance, readPngColorType };
