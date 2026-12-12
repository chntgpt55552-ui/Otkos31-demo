// Build an origin-bound phone PWA from a verified Git snapshot, without deploying it.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');

const repo = path.join(__dirname, '..');
const sharedHost = 'chntgpt55552-ui.github.io';
const testPrefix = 'otkos31-test-';
const sha256 = bytes => createHash('sha256').update(bytes);
const integrity = bytes => 'sha256-' + sha256(bytes).digest('base64');

function testOrigin(value) {
 const url = new URL(value);
 const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
 if (!(url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) ||
     ![url.origin, url.origin + '/'].includes(value) ||
     url.hostname.replace(/\.$/, '') === sharedHost) {
  throw Error('Нужен отдельный origin для ТЕСТ: HTTPS или HTTP на loopback. Общий адрес GitHub Pages запрещён.');
 }
 return url.origin;
}

function replaceOnce(source, from, to) {
 const parts = source.split(from);
 if (parts.length !== 2) throw Error('Неожиданный формат исходника: ' + from);
 return parts.join(to);
}

function buildTestPwa(read, {origin, sha}) {
 origin = testOrigin(origin);
 if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Нужен точный SHA исходной сборки');
 const sw = read('sw.js').toString();
 const source = sw.match(/^const CACHE='otkos31-demo-v([\w.-]+)-[a-f0-9]+';\nconst ASSETS=([\s\S]*?);\n(?=const ROOT=)/);
 if (!source) throw Error('Не распознан снимок PWA');
 const [, version, manifest] = source;
 const files = new Map();
 const rows = JSON.parse(manifest);
 for (const [url, hash] of rows) {
  const name = url === './' ? 'index.html' : url;
  if (!/^[\w-][\w.-]*$/.test(name) || files.has(name) || ['sw.js','BUILD.txt'].includes(name)) {
   throw Error('Недопустимый файл: ' + name);
  }
  const bytes = read(name);
  if (integrity(bytes) !== hash) throw Error('Неверный хеш: ' + name);
  files.set(name, bytes);
 }
 const get = name => files.get(name).toString();
 const testHtml = get('index.html').replace(/<title>[^<]+<\/title>/, '<title>ОТКОС31 — ТЕСТ</title>');
 let html = replaceOnce(testHtml, "a.download='OTKOS31_backup_'", "a.download='OTKOS31_TEST_backup_'");
 // Legacy sources have no slot; keep their packaged bytes reproducible.
 const buildSlot = '<button id="ot-test-build" type="button" hidden></button>';
 if (html.includes(buildSlot)) {
  html = replaceOnce(html, buildSlot, '<button id="ot-test-build" type="button" hidden data-source-sha="' + sha + '"></button>');
 }
 // Only TEST receives this explicit launcher. The fixture and implementation
 // come from the same Git commit as the app and join the existing HTML hash.
 const fixtureSlot = '/* TEST_R04_INSTALL_SLOT */';
 if (html.includes(fixtureSlot)) {
  const fixture = JSON.parse(read('tests/fixtures/calc-ui-r04.json').toString());
  if (fixture.schemaVersion !== 1 || fixture.orders?.length !== 1 ||
      fixture.orders[0]?.id !== 'calc-ui-r04' || fixture.orders[0].parent !== null ||
      !Array.isArray(fixture.journal) || fixture.journal.length !== 0) {
   throw Error('R04: ожидался один синтетический корневой заказ без операций');
  }
  const install = read('scripts/test-r04-loader.js').toString().trim();
  if (/<\/script/i.test(install)) throw Error('R04: недопустимый код загрузчика');
  const argument = JSON.stringify(fixture.orders[0]).replace(/</g, '\\u003c');
  html = replaceOnce(html, fixtureSlot, '(' + install + ')(' + argument + ');');
 }
 const manifestData = JSON.parse(get('manifest.webmanifest'));
 files.set('manifest.webmanifest', JSON.stringify({...manifestData, name:'ОТКОС31 — ТЕСТ', short_name:'ОТКОС31 ТЕСТ'}, null, 2) + '\n');

 // Match the installed TEST 31.33.1 entry point. Keep the parser in <head>
 // so Chrome discovers the manifest normally, without document.open().
 const opening = /^<!DOCTYPE html>\s*<html lang="ru"><head>/i;
 if (!opening.test(html)) throw Error('Не распознано начало HTML для ТЕСТ');
 // Escaping '<' prevents embedded script tags from closing the gate script.
 const scriptString = value => JSON.stringify(value).replace(/</g, '\\u003c');
 const sourceHtml = scriptString(html.replace(opening, ''));
 const refusal = scriptString(`<meta name="viewport" content="width=device-width,initial-scale=1"><title>ОТКОС31 — ТЕСТ</title></head><body><h1>Тестовая среда не запущена</h1>
<p>Откройте сборку на назначенном отдельном адресе. Рабочая база не открывалась.</p></body></html>`);
 files.set('index.html', `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<script>
if (window.top === window && location.origin === ${JSON.stringify(origin)} && ['/', '/index.html'].includes(location.pathname)) {
 document.write(${sourceHtml});
} else {
 document.write(${refusal});
}
</script>\n`);
 files.set('pwa-update.js', replaceOnce(get('pwa-update.js'), ": 'v' + window.otVersion;", ": 'ТЕСТ · v' + window.otVersion;"));

 let worker = sw.slice(source[0].length);
 worker = replaceOnce(worker, "startsWith('otkos31-demo-v')", "startsWith('" + testPrefix + "v')");
 worker = replaceOnce(worker, "startsWith('otkos31-demo-')", "startsWith('" + testPrefix + "')");
 if (worker.includes('otkos31-demo-')) throw Error('В воркере осталась ссылка на рабочий кеш');
 const guard = `if (self.registration.scope !== ${JSON.stringify(origin + '/')} || self.location.href !== ${JSON.stringify(origin + '/sw.js')}) {
 throw Error('ОТКОС31 ТЕСТ: неверный адрес service worker');
}
`;
 const assets = rows.map(([url]) => [url, integrity(files.get(url === './' ? 'index.html' : url))]);
 const digest = sha256(JSON.stringify(assets) + guard + worker).digest('hex').slice(0,16);
 files.set('sw.js', "const CACHE='" + testPrefix + 'v' + version + '-' + digest + "';\nconst ASSETS=" +
  JSON.stringify(assets, null, 1) + ';\n' + guard + worker);
 files.set('BUILD.txt', sha + '\n');
 return files;
}

if (require.main === module) {
 const [output, origin, ref = 'HEAD', ...extra] = process.argv.slice(2);
 if (!output || !origin || extra.length) throw Error('Usage: node scripts/package-test-pwa.cjs <new-output-dir> <test-origin> [source-commit]');
 const sha = execFileSync('git',['rev-parse','--verify','--end-of-options',ref+'^{commit}'],{cwd:repo,encoding:'utf8'}).trim();
 const files = buildTestPwa(name => execFileSync('git',['show',sha+':'+name],{cwd:repo,maxBuffer:4 * 1024 * 1024}), {origin,sha});
 fs.mkdirSync(output);
 for (const [name,bytes] of files) fs.writeFileSync(path.join(output,name),bytes,{flag:'wx'});
 console.log(path.resolve(output) + ' — ТЕСТ ' + origin + ' (' + sha + ')');
}

module.exports = {buildTestPwa};
