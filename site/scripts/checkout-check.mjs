import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION, PRICE, DOWNLOAD_URL, resolveCheckoutUrl, CHECKOUT_URL } from '../app/site.ts';

const site = 'https://striderwm.vercel.app';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Checkout remains disabled regardless of configuration', () => {
  for (const value of [undefined, '', 'false', 'true', 'True', '1']) {
    assert.equal(resolveCheckoutUrl(value, site), '');
  }
  assert.equal(CHECKOUT_URL, '');
  assert.equal(PRICE, 0);
});

test('Release version and legacy download redirect stay consistent', () => {
  assert.equal(APP_VERSION, JSON.parse(read('../../app/src-tauri/tauri.conf.json')).version);
  assert.equal(APP_VERSION, JSON.parse(read('../../app/package.json')).version);
  assert(read('../../packaging/windows/Strider.iss').includes(`#define AppVersion "${APP_VERSION}"`));
  assert(JSON.parse(read('../vercel.json')).redirects.some(redirect =>
    redirect.source === '/downloads/:file*' && redirect.destination === '/install/' && redirect.permanent === false));
  assert.equal(DOWNLOAD_URL, '/windows/Strider_' + APP_VERSION + '_x64-setup.exe');
});

test('Desktop does not expose a paid activation command', () => {
  assert(!read('../../app/src-tauri/src/main.rs').includes('licensing::license_action'));
  assert(!read('../../app/src/App.jsx').includes('function Licence('));
});
