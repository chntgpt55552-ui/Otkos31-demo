// Verify a prepared phone package against its exact Git source without deploying it.
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {lstatSync, readFileSync, readdirSync} = require('node:fs');
const {join, resolve} = require('node:path');
const {buildTestPwa} = require('./package-test-pwa.cjs');

const repo = resolve(__dirname, '..');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function verifyTestPwa(directory, readSource, {origin, sha}) {
 const expected = buildTestPwa(readSource, {origin, sha});
 const manifest = JSON.parse(expected.get('manifest.webmanifest'));
 for (const [field, value] of Object.entries({
  id: './', start_url: './', scope: './', display: 'standalone',
  name: 'ОТКОС31 — ТЕСТ', short_name: 'ОТКОС31 ТЕСТ'
 })) {
  if (manifest[field] !== value) throw Error('Неподдерживаемая идентичность TEST: ' + field);
 }

 if (!lstatSync(directory).isDirectory()) throw Error('Ожидается обычный каталог пакета TEST');
 const entries = new Map(readdirSync(directory, {withFileTypes: true}).map(entry => [entry.name, entry]));
 if ([...entries.keys()].some(name => !expected.has(name))) {
  throw Error('Пакет TEST содержит лишние файлы или каталоги');
 }

 const hashes = [];
 for (const name of [...expected.keys()].sort()) {
  const entry = entries.get(name);
  if (!entry || !entry.isFile()) throw Error('В пакете TEST отсутствует обычный файл: ' + name);
  const target = join(directory, name);
  const stat = lstatSync(target);
  const source = Buffer.from(expected.get(name));
  if (!stat.isFile() || stat.size !== source.length) throw Error('Файл TEST отличается от сборки: ' + name);
  const actual = readFileSync(target);
  if (!actual.equals(source)) throw Error('Файл TEST отличается от сборки: ' + name);
  hashes.push([name, digest(actual)]);
 }

 return {
  source_sha: sha,
  origin: new URL(origin).origin,
  cache: String(expected.get('sw.js')).match(/^const CACHE='([^']+)';/)[1],
  scope: manifest.scope,
  resources: expected.size - 2, // BUILD.txt and the worker itself are not cached assets.
  files: expected.size,
  package_sha256: digest(JSON.stringify(hashes))
 };
}

if (require.main === module) {
 try {
  const [directory, origin, sha, ...extra] = process.argv.slice(2);
  if (!directory || !origin || !/^[a-f0-9]{40}$/.test(sha) || extra.length) {
   throw Error('Usage: node scripts/verify-test-pwa.cjs <package-dir> <test-origin> <source-commit-sha>');
  }
  const git = args => execFileSync('git', args, {cwd: repo, maxBuffer: 4 * 1024 * 1024});
  if (String(git(['cat-file', '-t', sha])).trim() !== 'commit') throw Error('Нужен SHA коммита, а не дерева или файла');
  const result = verifyTestPwa(directory, name => git(['show', sha + ':' + name]), {origin, sha});
  console.log(JSON.stringify(result, null, 2));
 } catch (error) {
  console.error(error.message);
  process.exitCode = 1;
 }
}

module.exports = {verifyTestPwa};
