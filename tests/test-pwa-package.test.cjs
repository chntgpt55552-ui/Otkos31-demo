const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createHash} = require('node:crypto');
const {runInNewContext} = require('node:vm');
const {buildTestPwa} = require('../scripts/package-test-pwa.cjs');

const read = path => readFileSync(join(__dirname,'..',path));
const sha = 'a'.repeat(40);
const origin = 'http://localhost:8765';

test('phone test package refuses the shared Pages host, path-only separation and insecure remote addresses', () => {
 for (const address of ['https://chntgpt55552-ui.github.io', 'https://chntgpt55552-ui.github.io.:8443/',
  'https://chntgpt55552-ui.github.io/Otkos31-test/', 'https://test.example.invalid/preview/',
  'http://test.example.invalid', 'https://account@test.example.invalid', 'http://localhost:8765?mode=test', 'file:///']) {
  assert.throws(() => buildTestPwa(read,{origin:address,sha}), /origin/);
 }
});

test('phone test package verifies all source bytes before transformation', () => {
 assert.throws(() => buildTestPwa(name => name === 'index.html' ? Buffer.from('not the release') : read(name), {origin,sha}), /Неверный хеш: index.html/);
 assert.throws(() => buildTestPwa(read,{origin,sha:'main'}), /SHA/);
});

test('TEST packages only the fixed R04 order; unrelated data and transactions cannot be seeded', () => {
 const path = 'tests/fixtures/calc-ui-r04.json';
 const fixture = JSON.parse(read(path));
 const html = buildTestPwa(read,{origin,sha}).get('index.html');
 assert.match(html, /ot-test-add-r04/);
 assert.doesNotMatch(read('index.html').toString(), /ot-test-add-r04|calc-ui-r04/);
 const invalid = [
  {...fixture, orders: [fixture.orders[0], fixture.orders[0]]},
  {...fixture, orders: [{...fixture.orders[0], id:'other'}]},
  {...fixture, journal: [{id:'operation'}]},
 ];
 for (const data of invalid) {
  assert.throws(() => buildTestPwa(name => name === path ? Buffer.from(JSON.stringify(data)) : read(name), {origin,sha}), /R04/);
 }
});

test('isolated snapshot has a bound entry point and worker, exact assets and a dedicated cache family', () => {
 const files = buildTestPwa(read,{origin,sha});
 const sw = files.get('sw.js');
 assert.match(sw, /^const CACHE='otkos31-test-v/);
 assert.doesNotMatch(sw, /otkos31-demo-/);
 assert.ok(sw.includes(JSON.stringify(origin+'/sw.js')));
 assert.ok(files.get('index.html').includes('location.origin === '+JSON.stringify(origin)));
 assert.equal(JSON.parse(files.get('manifest.webmanifest')).name,'ОТКОС31 — ТЕСТ');
 assert.equal(files.get('BUILD.txt'),sha+'\n');
 const another=buildTestPwa(read,{origin,sha:'b'.repeat(40)});
 assert.notEqual(files.get('index.html'),another.get('index.html'));
 assert.notEqual(sw.match(/^const CACHE=.*$/m)[0],another.get('sw.js').match(/^const CACHE=.*$/m)[0]);
 assert.doesNotMatch(read('index.html').toString(),/data-source-sha=/);
 const rows = JSON.parse(sw.match(/^const ASSETS=([\s\S]*?);\n/m)[1]);
 for (const [url,hash] of rows) {
  const name = url === './' ? 'index.html' : url;
  assert.equal(hash,'sha256-'+createHash('sha256').update(files.get(name)).digest('base64'),name);
 }
 assert.deepEqual(files,buildTestPwa(read,{origin,sha}));
});

test('the startup guard emits the app head only for the assigned top-level address', () => {
 const entry = buildTestPwa(read,{origin,sha}).get('index.html');
 const parserScript = entry.match(/^<!doctype html>\n<html lang="ru"><head><meta charset="utf-8">\n<script>\n([\s\S]*)\n<\/script>\n$/);
 assert.ok(parserScript, 'the guard must run in the document head');
 function render(host, pathname, topLevel = true) {
  const window = {};
  window.top = topLevel ? window : {};
  const output = [];
  runInNewContext(parserScript[1], {window, location: {origin: host, pathname},
   document: {write: value => output.push(value)}});
  assert.equal(output.length,1);
  return output[0];
 }
 for (const pathname of ['/', '/index.html']) {
  const app = render(origin, pathname);
  assert.match(app, /<link rel="manifest"[^>]+href="\.\/manifest\.webmanifest"[^>]*>[\s\S]*?<\/head>/);
  assert.doesNotMatch(app, /Тестовая среда не запущена|<!doctype html>|<head>/i);
  assert.ok(app.includes('data-source-sha="'+sha+'"'));
 }
 for (const args of [[origin,'/other/'], ['http://127.0.0.1:8765','/'], [origin,'/',false]]) {
  const refusal = render(...args);
  assert.match(refusal, /<h1>Тестовая среда не запущена<\/h1>/);
  assert.doesNotMatch(refusal, /rel="manifest"|window\.otVersion|data-source-sha|<script/);
 }
});
