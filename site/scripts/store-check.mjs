import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const id = '9STRIDERTEST';
const target = 'https://apps.microsoft.com/detail/' + id;
const cases = [
  [undefined, undefined], [id, undefined], [id, 'false'], [id, 'True'],
  [undefined, 'true'], ['', 'true'], ['short', 'true'], [id + 'X', 'true'],
  ['9STRIDER TES', 'true'], ['9STRIDER?EST', 'true'], ['https://example.org', 'true'],
  [id, 'true', target], ['  ' + id.toLowerCase() + '  ', 'true', target],
];

for (const [i, [product, live, expected = '']] of cases.entries()) {
  test('Store link configuration ' + (i + 1), async () => {
    if (product === undefined) delete process.env.NEXT_PUBLIC_MICROSOFT_STORE_ID;
    else process.env.NEXT_PUBLIC_MICROSOFT_STORE_ID = product;
    if (live === undefined) delete process.env.NEXT_PUBLIC_STORE_LIVE;
    else process.env.NEXT_PUBLIC_STORE_LIVE = live;
    const config = await import('../app/site.ts?case=' + i);
    assert.equal(config.STORE_URL, expected);
    assert.equal(config.STORE_STATUS, expected ? 'Available on Microsoft Store' : 'Coming to Microsoft Store');
  });
}

test('Website and Windows report the same release and old installers redirect', async () => {
  const config = await import('../app/site.ts');
  const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  assert.equal(config.APP_VERSION, json('../../app/src-tauri/tauri.conf.json').version);
  assert.equal(config.APP_VERSION, json('../../app/package.json').version);
  assert.equal(config.PRICE, 12);
  assert(json('../vercel.json').redirects.some(r =>
    r.source === '/downloads/:file*' && r.destination === '/install/' && r.permanent === false));
});
