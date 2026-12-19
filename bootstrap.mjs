// FOLIO bootstrap — downloads the FOLIO deployment package from Google Drive,
// extracts it over the project root, then installs and builds.
// Reproduces the prior deployment behavior (Drive-hosted source package) with a
// pinned, link-shared file so builds do not depend on folder listing or sign-in.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';

const FOLDER_ID = '1a1sAqDp3C4m_ReGWWY0n5P3VXSdoCMfc';
const PINNED_FILE_ID = '1IwlA0OMubKWTtlTtIyWBEA6UfSG_w2t7'; // FOLIO-Deploy-Package-v5.14.zip
const VERSION = 'v5.14';
const FILE_ID = process.env.FOLIO_PACKAGE_FILE_ID || PINNED_FILE_ID;
const ZIP_URLS = process.env.FOLIO_ZIP_URL
  ? [process.env.FOLIO_ZIP_URL]
  : [
      `https://drive.usercontent.google.com/download?id=${FILE_ID}&export=download`,
      `https://drive.google.com/uc?export=download&id=${FILE_ID}`,
    ];

function log(msg) {
  console.log(`[folio-bootstrap] ${msg}`);
}

async function downloadZip(dest) {
  let lastErr;
  for (const url of ZIP_URLS) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      // A real ZIP starts with the "PK" signature; an HTML page means the link
      // is no longer publicly downloadable (e.g. it redirected to sign-in).
      if (buf.length < 22 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
        throw new Error(
          `Unexpected HTML response from Drive (content-type: ${res.headers.get('content-type')}, bytes: ${buf.length}). ` +
            'The package link must be shared as "anyone with the link: viewer".'
        );
      }
      writeFileSync(dest, buf);
      log(`Downloaded ${buf.length} bytes to ${dest}`);
      return;
    } catch (err) {
      lastErr = err;
      log(`Download attempt failed for ${url.split('?')[0]}: ${err.message}`);
    }
  }
  throw lastErr;
}

function extractZip(zipPath, destDir) {
  const buf = readFileSync(zipPath);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a valid ZIP archive (EOCD record missing)');
  const entryCount = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  let files = 0;
  for (let n = 0; n < entryCount; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('Corrupt ZIP central directory');
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    off += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    if (name.includes('..') || name.startsWith('/')) {
      log(`Skipping unsafe entry ${name}`);
      continue;
    }
    if (buf.readUInt32LE(localOff) !== 0x04034b50) throw new Error(`Corrupt ZIP local header for ${name}`);
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    const data = method === 0 ? comp : method === 8 ? inflateRawSync(comp) : null;
    if (!data) throw new Error(`Unsupported compression method ${method} for ${name}`);
    const out = resolve(destDir, name);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, data);
    files++;
  }
  log(`Extracted ${files} files`);
}

const zipPath = `/tmp/folio-${VERSION.replace(/\./g, '')}.zip`;
log(`FOLIO ${VERSION} bootstrap starting (folder ${FOLDER_ID})`);
await downloadZip(zipPath);
extractZip(zipPath, process.cwd());
log('Installing dependencies...');
execSync('npm ci', { stdio: 'inherit', cwd: process.cwd() });
log('Building...');
execSync('npm run build', { stdio: 'inherit', cwd: process.cwd() });
log(`FOLIO ${VERSION} bootstrap complete.`);
