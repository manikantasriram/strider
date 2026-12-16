import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION, PRICE, DOWNLOAD_URL, resolveCheckoutUrl } from '../app/site.ts';

const site = 'https://striderwm.vercel.app';

test('Only the literal true switch enables checkout', () => {
  for (const value of [undefined, '', 'false', 'True', '1']) {
    assert.equal(resolveCheckoutUrl(value, site), '');
  }
});

test('Checkout uses the live Strider product and an informational return page', () => {
  const checkout = new URL(resolveCheckoutUrl('true', site));
  assert.equal(checkout.origin, 'https://checkout.dodopayments.com');
  assert.match(checkout.pathname, /^\/buy\/pdt_[A-Za-z0-9]+$/);
  assert.equal(checkout.searchParams.get('quantity'), '1');
  assert.equal(checkout.searchParams.get('redirect_url'), site + '/thanks/');
});

test('The release remains 1.0 at $12 and historical installer links remain redirected', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(APP_VERSION, JSON.parse(read('../../app/src-tauri/tauri.conf.json')).version);
  assert.equal(APP_VERSION, JSON.parse(read('../../app/package.json')).version);
  assert(read('../../packaging/windows/Strider.iss').includes(`#define AppVersion "${APP_VERSION}"`));
  assert.equal(PRICE, 12);
  assert(JSON.parse(read('../vercel.json')).redirects.some(redirect =>
    redirect.source === '/downloads/:file*' && redirect.destination === '/install/' && redirect.permanent === false));
});

test('Trial download and paid activation refer to the same version and product', () => {
  const cfg = JSON.parse(readFileSync(new URL('../../config/license.json',import.meta.url),'utf8'));
  assert.equal(cfg.dodo.environment, 'live');
  assert.equal(cfg.checkout_url,resolveCheckoutUrl('true',site));
  assert.equal(cfg.price,'$' + PRICE);
  assert.equal(DOWNLOAD_URL,'/windows/Strider_' + APP_VERSION + '_x64-setup.exe');
  const source = readFileSync(new URL('../../crates/core/src/license.rs',import.meta.url),'utf8');
  assert.match(source,/TRIAL_DAYS: i64 = 7;/);
});
