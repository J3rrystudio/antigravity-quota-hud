const fs = require("fs");
const path = require("path");

function readArchive(archivePath) {
  const buf = fs.readFileSync(archivePath);
  const headerSize = buf.readUInt32LE(4);
  const headerPickle = buf.subarray(8, 8 + headerSize);
  const idx = headerPickle.indexOf(Buffer.from('{"files"'));
  if (idx < 0) throw new Error("asar json header not found");
  const lastBrace = headerPickle.lastIndexOf(0x7d);
  const header = JSON.parse(headerPickle.subarray(idx, lastBrace + 1).toString("utf8"));
  const dataOffset = 8 + headerSize;
  return { buf, header, dataOffset, headerSize };
}

function walk(node, prefix, out) {
  if (!node || !node.files) return;
  for (const [name, child] of Object.entries(node.files)) {
    const p = prefix ? prefix + "/" + name : name;
    if (child.files) walk(child, p, out);
    else out.push({ path: p, node: child });
  }
}

function getNode(header, relPath) {
  const parts = relPath.replace(/^\/+/, "").split("/");
  let node = header;
  for (const part of parts) {
    if (!node.files || !node.files[part]) return null;
    node = node.files[part];
  }
  return node;
}

function extractFile(archivePath, relPath) {
  const { buf, header, dataOffset } = readArchive(archivePath);
  const node = getNode(header, relPath);
  if (!node || node.offset === undefined) throw new Error("missing " + relPath);
  const offset = parseInt(node.offset, 10);
  return buf.subarray(dataOffset + offset, dataOffset + offset + node.size);
}

function setFile(header, relPath, size, offsetStr) {
  const parts = relPath.replace(/^\/+/, "").split("/");
  let node = header;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!node.files) node.files = {};
    if (i === parts.length - 1) {
      const prev = node.files[part] || {};
      node.files[part] = {
        size,
        offset: offsetStr,
        ...(prev.integrity ? { integrity: prev.integrity } : {}),
        ...(prev.executable ? { executable: true } : {}),
      };
    } else {
      if (!node.files[part]) node.files[part] = { files: {} };
      node = node.files[part];
    }
  }
}

function sha256(buf) {
  return require("crypto").createHash("sha256").update(buf).digest("hex");
}

function integrityFor(buf) {
  const hash = sha256(buf);
  return { algorithm: "SHA256", hash, blockSize: 4194304, blocks: [hash] };
}

function pack(headerTemplate, files /* {path, data}[] */, unpackedMeta /* {path, node}[] */) {
  // Rebuild header from template walk: keep unpacked/link entries as-is, replace packed file data
  const fileMap = new Map(files.map((f) => [f.path.replace(/^\/+/, ""), f.data]));
  const packed = [];
  function cloneDir(src, prefix) {
    const out = { files: {} };
    for (const [name, child] of Object.entries(src.files || {})) {
      const p = prefix ? prefix + "/" + name : name;
      if (child.files) {
        out.files[name] = cloneDir(child, p);
      } else if (child.unpacked || child.link !== undefined) {
        out.files[name] = { ...child };
      } else {
        const data = fileMap.has(p)
          ? fileMap.get(p)
          : null; // filled later from original archive by caller
        if (!data) throw new Error("missing packed data for " + p);
        packed.push({ path: p, name, data });
        out.files[name] = {
          size: data.length,
          offset: "0", // placeholder
          integrity: integrityFor(data),
          ...(child.executable ? { executable: true } : {}),
        };
      }
    }
    return out;
  }
  // We'll pack in walk order, assigning offsets.
  const newHeader = cloneDir(headerTemplate, "");
  let offset = 0;
  function assign(dir) {
    for (const [name, child] of Object.entries(dir.files || {})) {
      if (child.files) assign(child);
      else if (child.offset !== undefined && !child.unpacked) {
        // find matching packed entry by mutating in walk order
      }
    }
  }
  // Better: walk same order as packed[] was filled
  function assign2(dir, prefix) {
    for (const [name, child] of Object.entries(dir.files || {})) {
      const p = prefix ? prefix + "/" + name : name;
      if (child.files) assign2(child, p);
      else if (!child.unpacked && child.link === undefined) {
        const data = fileMap.get(p);
        child.offset = String(offset);
        child.size = data.length;
        offset += data.length;
      }
    }
  }
  assign2(newHeader, "");
  const json = JSON.stringify(newHeader);
  // pickle header: uint32 size + json + pad to 4
  const jsonBuf = Buffer.from(json, "utf8");
  const payloadSize = jsonBuf.length;
  // Chromium pickle: 4 byte payload size, then data, padded to 4-byte alignment
  const pad = (4 - (payloadSize % 4)) % 4;
  const headerPickle = Buffer.alloc(4 + payloadSize + pad);
  headerPickle.writeUInt32LE(payloadSize, 0);
  jsonBuf.copy(headerPickle, 4);
  // size pickle: 4 byte (value 4) + 4 byte headerSize
  const sizePickle = Buffer.alloc(8);
  sizePickle.writeUInt32LE(4, 0);
  sizePickle.writeUInt32LE(headerPickle.length, 4);
  const parts = [sizePickle, headerPickle];
  function collect(dir, prefix) {
    for (const [name, child] of Object.entries(dir.files || {})) {
      const p = prefix ? prefix + "/" + name : name;
      if (child.files) collect(child, p);
      else if (!child.unpacked && child.link === undefined) {
        parts.push(fileMap.get(p));
      }
    }
  }
  collect(newHeader, "");
  return Buffer.concat(parts);
}

function loadAllPacked(archivePath) {
  const { buf, header, dataOffset } = readArchive(archivePath);
  const files = [];
  const all = [];
  walk(header, "", all);
  for (const f of all) {
    if (f.node.unpacked || f.node.link !== undefined) continue;
    if (f.node.offset === undefined) continue;
    const offset = parseInt(f.node.offset, 10);
    const data = Buffer.from(buf.subarray(dataOffset + offset, dataOffset + offset + f.node.size));
    files.push({ path: f.path, data });
  }
  return { header, files };
}

module.exports = { readArchive, walk, getNode, extractFile, integrityFor, pack, loadAllPacked, sha256 };
