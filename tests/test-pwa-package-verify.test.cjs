const {test} = require('node:test');
const assert = require('node:assert/strict');
const {mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const {tmpdir} = require('node:os');
const {dirname, join} = require('node:path');
const {buildTestPwa} = require('../scripts/package-test-pwa.cjs');
const {verifyTestPwa} = require('../scripts/verify-test-pwa.cjs');

const origin = 'https://test.example.invalid';
const sha = 'a'.repeat(40);
const read = name => readFileSync(join(__dirname, '..', name));

function fixture(t, options = {origin, sha}, readSource = read) {
 const files = buildTestPwa(readSource, options);
 const dir = mkdtempSync(join(tmpdir(), 'otkos-pwa-verify-'));
 t.after(() => rmSync(dir, {recursive: true, force: true}));
 for (const [name, bytes] of files) writeFileSync(join(dir, name), bytes);
 return {files, dir};
}

test('verification confirms every package file and returns reproducible evidence', t => {
 const first = fixture(t);
 const other = fixture(t);
 const proof = verifyTestPwa(first.dir, read, {origin, sha});
 assert.deepEqual(proof, verifyTestPwa(other.dir, read, {origin: origin + '/', sha}));
 assert.equal(proof.source_sha, sha);
 assert.equal(proof.origin, origin);
 assert.equal(proof.scope, './');
 assert.match(proof.cache, /^otkos31-test-v/);
 assert.equal(proof.resources, first.files.size - 2);
 assert.equal(proof.files, first.files.size);
 assert.match(proof.package_sha256, /^[a-f0-9]{64}$/);
});

test('verification rejects the wrong source or origin even for a validly generated package', t => {
 const {dir} = fixture(t);
 assert.throws(() => verifyTestPwa(dir, read, {origin, sha: 'b'.repeat(40)}), /BUILD\.txt/);
 assert.throws(() => verifyTestPwa(dir, read, {origin: 'https://other.example.invalid', sha}), /index\.html|sw\.js/);
});

test('verification rejects unexpected files and directories without reading their content', t => {
 const {dir} = fixture(t);
 const extraFile = join(dir, 'unexpected.json');
 writeFileSync(extraFile, '{}');
 assert.throws(() => verifyTestPwa(dir, read, {origin, sha}), /лишние/);
 rmSync(extraFile);
 mkdirSync(join(dir, 'unlisted'));
 assert.throws(() => verifyTestPwa(dir, read, {origin, sha}), /лишние/);
});

test('verification rejects missing assets or links instead of regular files', t => {
 const {dir} = fixture(t);
 const file = join(dir, 'icon.svg');
 const outside = join(dirname(file), 'icon-512.png');
 rmSync(file);
 assert.throws(() => verifyTestPwa(dir, read, {origin, sha}), /обычный файл: icon\.svg/);
 symlinkSync(outside, file);
 assert.throws(() => verifyTestPwa(dir, read, {origin, sha}), /обычный файл: icon\.svg/);
});

test('verification rejects modified bytes even when the asset hash in the worker is refreshed', t => {
 const {dir, files} = fixture(t);
 const hash = data => createHash('sha256').update(data).digest('base64');
 const icon = files.get('icon.svg');
 const changed = Buffer.concat([icon, Buffer.from('\n')]);
 writeFileSync(join(dir, 'icon.svg'), changed);
 writeFileSync(join(dir, 'sw.js'), String(files.get('sw.js')).replace(hash(icon), hash(changed)));
 assert.throws(() => verifyTestPwa(dir, read, {origin, sha}), /отличается от сборки: icon\.svg/);
});

test('verification rejects a source manifest with a different TEST scope even if freshly packaged', t => {
 const bytes = Buffer.from(JSON.stringify({...JSON.parse(read('manifest.webmanifest')), scope:'./other/'}));
 const hash = data => createHash('sha256').update(data).digest('base64');
 const altered = name => name === 'manifest.webmanifest' ? bytes : name === 'sw.js'
  ? Buffer.from(String(read(name)).replace(hash(read('manifest.webmanifest')), hash(bytes))) : read(name);
 const {dir} = fixture(t, {origin, sha}, altered);
 assert.throws(() => verifyTestPwa(dir, altered, {origin, sha}), /идентичность TEST: scope/);
});
