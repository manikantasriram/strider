// Run with Node 22. Mirror the native updater's host, size, signature and channel checks.
import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOWNLOAD_URL, INSTALLER_SHA256 } from '../app/site.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const config = name => readFileSync(resolve(root, '../config', name), 'utf8').trim();
const key = createPublicKey({ format: 'jwk', key: {
  kty: 'RSA', n: Buffer.from(config('update-key.txt'), 'base64').toString('base64url'), e: 'AQAB',
}});
const max = 64 * 1024 * 1024;
const live = process.argv.includes('--live');
const source = process.argv.includes('--source') ? 'public' : 'out';
const digest = data => createHash('sha256').update(data).digest('hex');

async function read(path, limit) {
  if (!live) {
    const bytes = readFileSync(resolve(root, source, '.' + path));
    assert(bytes.length <= limit, path);
    return bytes;
  }
  const res = await fetch('https://striderwm.vercel.app' + path, {
    redirect: 'error', signal: AbortSignal.timeout(30000), cache: 'no-store',
  });
  assert.equal(res.status, 200, path);
  const chunks = [];
  let length = 0;
  for await (const chunk of res.body) {
    length += chunk.length;
    assert(length <= limit, path);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const setup = await read(DOWNLOAD_URL, max);
assert.equal(setup.subarray(0, 2).toString(), 'MZ');
assert.equal(digest(setup), INSTALLER_SHA256);
const checksum = await read('/windows/SHA256SUMS.txt', 1024);
assert.deepEqual(checksum.toString().trim().split(/\s+/), [INSTALLER_SHA256, DOWNLOAD_URL.split('/').pop()]);
console.log('PASS installer', setup.length, INSTALLER_SHA256);
for (const channel of ['stable','beta']) {
  const path = '/updates/' + channel + '.json';
  const raw = (await read(path, 8192)).toString().trim();
  if (raw === '{"current":true}') {
    console.log('PASS', channel, 'no release pending');
    continue;
  }
  const r = JSON.parse(raw);
  assert.deepEqual(Object.keys(r).sort(), ['build','channel','sha256','signature','size']);
  assert.equal(r.channel, channel);
  assert(Number.isInteger(r.build) && r.build > 0 && r.build <= 0xffffffff);
  assert(Number.isInteger(r.size) && r.size >= 1024 && r.size <= max);
  assert.match(r.sha256, /^[a-f0-9]{64}$/);
  const bytes = Buffer.from(['strider-windows-x64-v1',channel,r.build,r.size,r.sha256].join('|'));
  assert(verify('sha256', bytes, key, Buffer.from(r.signature, 'base64')), 'Untrusted ' + channel + ' release');
  const binary = await read('/updates/' + channel + '/' + r.build + '.exe', r.size);
  assert.equal(binary.length, r.size);
  assert.equal(binary.subarray(0,2).toString(), 'MZ');
  assert.equal(digest(binary), r.sha256);
  if (channel === 'stable') {
    assert.equal(digest(binary), INSTALLER_SHA256);
    assert.equal(r.build, Number(config('update-build.txt')));
  }
  console.log('PASS', channel, r.build);
}
if (live) {
  const install = (await read('/install/', 2000000)).toString();
  assert(install.includes(INSTALLER_SHA256), 'Live install page is missing the expected installer checksum');
  // Next.js can render the download link in a shared client component; verify its href on the homepage below.
  const page = (await read('/', 3000000)).toString();
  // The legacy installer must not be advertised as a free release before validation.
  assert(page.includes('href="/install/"'), 'Homepage is missing the release-availability link');
  assert(!page.includes('href="' + DOWNLOAD_URL + '"'), 'Homepage promotes the legacy trial installer directly');
  assert(page.includes('href="/engineering/"'), 'Homepage is missing the engineering link');
  assert((await read('/sitemap.xml', 500000)).toString().includes('/engineering/'));
  const notes = (await read('/release-notes/', 2000000)).toString();
  const support = (await read('/support/', 2000000)).toString();
  assert(notes.includes('Strider 1.0.0'), 'Release notes must identify the current version');
  assert(notes.includes('legacy trial edition'), 'Release notes must disclose the legacy trial installer');
  for (const content of [page, install, notes, support]) {
    assert(!/\bStrider[ _-]+v?2[.]|\b2[.]0[.]9\b/i.test(content));
  }
  console.log('PASS production page, installer instructions and sitemap');
}
