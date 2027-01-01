// Checks the update files the way an installed Strider does, and that the
// download matches the checksum on the website.
//   node site/scripts/verify-release.mjs          the files in site/public
//   node site/scripts/verify-release.mjs --live   the published site and GitHub release
import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DOWNLOAD_URL, INSTALLER_SHA256, SITE_URL } from '../app/site.ts';

const live = process.argv.includes('--live');
const MAX = 64 * 1024 * 1024;
const config = name => readFileSync(new URL(`../../config/${name}`, import.meta.url), 'utf8').trim();
const key = createPublicKey({ format: 'jwk', key: { kty: 'RSA', n: Buffer.from(config('update-key.txt'), 'base64').toString('base64url'), e: 'AQAB' } });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function download(url, redirect) {
  const res = await fetch(url, { redirect, cache: 'no-store', signal: AbortSignal.timeout(60000) });
  assert.equal(res.status, 200, url);
  return Buffer.from(await res.arrayBuffer());
}
const read = path => live ? download(SITE_URL + path, 'error') : readFileSync(new URL('../public' + path, import.meta.url));

assert.match(INSTALLER_SHA256, /^[a-f0-9]{64}$/, 'site.ts has no installer checksum');
for (const channel of ['stable', 'beta']) {
  const raw = (await read(`/updates/${channel}.json`)).toString().trim();
  const r = JSON.parse(raw);
  assert.deepEqual(Object.keys(r).sort(), ['build', 'channel', 'sha256', 'signature', 'size']);
  assert.equal(r.channel, channel);
  assert.equal(r.build, Number(config('update-build.txt')), `${channel} offers a different build`);
  assert(r.size >= 1024 && r.size <= MAX, 'size');
  assert(verify('sha256', Buffer.from(`strider-windows-x64-v1|${channel}|${r.build}|${r.size}|${r.sha256}`), key, Buffer.from(r.signature, 'base64')), `${channel}: bad signature`);
  const exe = await read(`/updates/${channel}/${r.build}.exe`);
  assert.equal(exe.length, r.size);
  assert.equal(exe.subarray(0, 2).toString(), 'MZ');
  assert.equal(sha(exe), r.sha256);
  assert.equal(r.sha256, INSTALLER_SHA256, `${channel} and the website name different installers`);
  console.log(`Passed: ${channel} update, build ${r.build}`);
}
if (live) {
  assert.equal(sha(await download(DOWNLOAD_URL, 'follow')), INSTALLER_SHA256, 'the GitHub download has a different checksum');
  assert((await read('/install/')).includes(INSTALLER_SHA256), 'the install page shows a different checksum');
  assert((await read('/')).includes(DOWNLOAD_URL), 'the home page links to a different download');
  console.log('Passed: download, install page and home page');
}
