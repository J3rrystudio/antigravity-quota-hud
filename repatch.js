"use strict";
const fs = require("fs");
const path = require("path");
const { extractFile, loadAllPacked, sha256 } = require("./asar-tools.js");

const TESTED_VERSION_PREFIX = "2.35";
const MARKER = "AGY_USAGE_HUD";

function packFixed(headerTemplate, fileMap) {
  function cloneDir(src) {
    const out = { files: {} };
    for (const [name, child] of Object.entries(src.files || {})) {
      if (child.files) out.files[name] = cloneDir(child);
      else if (child.unpacked || child.link !== undefined) out.files[name] = { ...child };
      else out.files[name] = { size: 0, offset: "0" };
    }
    return out;
  }
  const newHeader = cloneDir(headerTemplate);
  let offset = 0;
  const blobs = [];
  function assign(src, dir, prefix) {
    for (const [name, child] of Object.entries(src.files || {})) {
      const p = prefix ? prefix + "/" + name : name;
      if (child.files) assign(child, dir.files[name], p);
      else if (child.unpacked || child.link !== undefined) continue;
      else {
        const data = fileMap.get(p);
        if (!data) throw new Error("missing packed data for " + p);
        const hash = sha256(data);
        dir.files[name] = {
          size: data.length,
          offset: String(offset),
          integrity: { algorithm: "SHA256", hash, blockSize: 4194304, blocks: [hash] },
          ...(child.executable ? { executable: true } : {}),
        };
        blobs.push(data);
        offset += data.length;
      }
    }
  }
  assign(headerTemplate, newHeader, "");
  const jsonBuf = Buffer.from(JSON.stringify(newHeader), "utf8");
  const stringPayloadLen = 4 + jsonBuf.length;
  const stringPad = (4 - (stringPayloadLen % 4)) % 4;
  const picklePayloadSize = stringPayloadLen + stringPad;
  const headerPickle = Buffer.alloc(4 + picklePayloadSize);
  headerPickle.writeUInt32LE(picklePayloadSize, 0);
  headerPickle.writeUInt32LE(jsonBuf.length, 4);
  jsonBuf.copy(headerPickle, 8);
  const sizePickle = Buffer.alloc(8);
  sizePickle.writeUInt32LE(4, 0);
  sizePickle.writeUInt32LE(headerPickle.length, 4);
  return Buffer.concat([sizePickle, headerPickle, ...blobs]);
}

function readVersion(asarPath) {
  try {
    const raw = extractFile(asarPath, "package.json").toString("utf8");
    const j = JSON.parse(raw);
    return String(j.version || j.productVersion || "unknown");
  } catch {
    return "unknown";
  }
}

function injectPreload(src, hook) {
  if (src.includes(MARKER) && src.includes("installAgyUsageHud();")) {
    return { text: src, already: true };
  }
  const re = /if\s*\(\s*!isRemoteWindow\s*\)\s*\{[^{}]*installWcvThreeLayerHoleReporter\(\);[^{}]*\}/;
  const m = src.match(re);
  if (!m) {
    throw new Error("preload needle not found; this Antigravity version is not supported yet");
  }
  if (m[0].includes("installAgyUsageHud();")) {
    return { text: hook + "\n" + src, already: false };
  }
  const replaced = src.replace(re, m[0].replace(
    "installWcvThreeLayerHoleReporter();",
    "installWcvThreeLayerHoleReporter();\n    installAgyUsageHud();"
  ));
  return { text: hook + "\n" + replaced, already: false };
}

function injectIpc(src, hook) {
  if (src.includes(MARKER) && src.includes("agy-usage-hud:get-quota")) {
    return { text: src, already: true };
  }
  let out = src;
  if (!/require\(["']\.\/authBootstrap["']\)/.test(out)) {
    const needles = [
      'const url_1 = require("url");',
      "const url_1 = require('url');",
      'const path = __importStar(require("path"));',
    ];
    let inserted = false;
    for (const n of needles) {
      if (out.includes(n)) {
        out = out.replace(n, n + '\nconst https = require("https");\nconst http = require("http");\nconst authBootstrap_1 = require("./authBootstrap");');
        inserted = true;
        break;
      }
    }
    if (!inserted) throw new Error("ipcHandlers require needle not found; this Antigravity version is not supported yet");
  } else if (!/require\(["']https["']\)/.test(out)) {
    out = out.replace('const authBootstrap_1 = require("./authBootstrap");', 'const https = require("https");\nconst http = require("http");\nconst authBootstrap_1 = require("./authBootstrap");');
  }
  if (!out.includes("function registerIpcHandlers")) {
    throw new Error("registerIpcHandlers not found; this Antigravity version is not supported yet");
  }
  if (!out.includes(MARKER)) {
    out = out.replace("function registerIpcHandlers", hook + "\nfunction registerIpcHandlers");
  }
  const wcv = /(0, wcvIpcHandlers_1\.registerWcvIpcHandlers)\([^;]*\);/;
  if (!out.includes("agy-usage-hud:get-quota")) {
    if (!wcv.test(out)) throw new Error("registerWcvIpcHandlers needle not found; this Antigravity version is not supported yet");
    out = out.replace(wcv, "localOnly('agy-usage-hud:get-quota', async () => agyUsageHudFetchQuota());\n    $&");
  }
  return { text: out, already: false };
}

function main() {
  const asarPath = process.argv[2];
  const outPath = process.argv[3];
  const resourcesDir = process.argv[4] || path.dirname(asarPath);
  if (!asarPath || !outPath) {
    console.error("usage: repatch.js <in.asar> <out.asar> [resourcesDir]");
    process.exit(2);
  }
  const hookPre = fs.readFileSync(path.join(__dirname, "hook-preload.js"), "utf8");
  const hookIpc = fs.readFileSync(path.join(__dirname, "hook-ipc.js"), "utf8");
  const version = readVersion(asarPath);
  console.log("detected version " + version);
  if (version !== "unknown" && !version.startsWith(TESTED_VERSION_PREFIX)) {
    console.log("warning: tested on " + TESTED_VERSION_PREFIX + ".x; this install is " + version + ". will try if hooks still match.");
  }
  let preload = extractFile(asarPath, "dist/preload.js").toString("utf8");
  let ipc = extractFile(asarPath, "dist/ipcHandlers.js").toString("utf8");
  const pre = injectPreload(preload, hookPre);
  const ip = injectIpc(ipc, hookIpc);
  if (pre.already && ip.already) {
    fs.copyFileSync(asarPath, outPath);
    console.log("already patched");
    process.exit(0);
  }
  const { header, files } = loadAllPacked(asarPath);
  const fileMap = new Map(files.map((f) => [f.path, f.data]));
  fileMap.set("dist/preload.js", Buffer.from(pre.text));
  fileMap.set("dist/ipcHandlers.js", Buffer.from(ip.text));
  const packed = packFixed(header, fileMap);
  fs.writeFileSync(outPath, packed);
  const checkPre = extractFile(outPath, "dist/preload.js").toString("utf8");
  const checkIpc = extractFile(outPath, "dist/ipcHandlers.js").toString("utf8");
  if (!checkPre.includes(MARKER) || !checkIpc.includes("agy-usage-hud:get-quota")) {
    throw new Error("verify failed: hook marker missing after pack");
  }
  const bakName = "app.asar.official-" + version + ".bak";
  console.log("repatched ok bak=" + bakName);
}

main();
