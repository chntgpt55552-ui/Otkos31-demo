import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';

const pilot = fileURLToPath(new URL('../', import.meta.url));
const repository = resolve(pilot, '../..');
const dist = resolve(pilot, 'dist');
const read = path => readFile(resolve(repository, path), 'utf8');
const readPilot = path => readFile(resolve(pilot, path), 'utf8');

function replaceOnce(html, marker, value) {
  if (html.split(marker).length !== 2) throw Error(`Legacy insertion point changed: ${marker}`);
  return html.replace(marker, () => value);
}

function script(source) {
  return `<script>${source.replace(/<\/script/gi, '<\\/script')}</script>`;
}

const bundle = await build({
  root: pilot,
  configFile: false,
  plugins: [vue()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: { entry: resolve(pilot, 'src/app/main.js'), name: 'Otkos31OrdersPilot', formats: ['iife'] }
  }
});
const vueChunk = bundle[0].output.find(output => output.type === 'chunk' && output.isEntry);
if (!vueChunk) throw Error('Vite did not produce the Vue entry');

const fixture = await readPilot('tests/fixture.json');
const isolation = script(`window.otOrdersPilotFixture = ${JSON.stringify(JSON.parse(fixture))};`)
  + script(await readPilot('src/app/isolate-legacy.js'));
let source = await read('index.html');
source = replaceOnce(source, '<head>', '<head>' + isolation);
source = replaceOnce(source, '<link rel="manifest" crossorigin="use-credentials" href="./manifest.webmanifest">', '');
source = replaceOnce(source, '<script src="pwa-update.js"></script>', '');
const icon = Buffer.from(await read('icon.svg')).toString('base64');
source = replaceOnce(source, '<link rel="icon" href="./icon.svg">', `<link rel="icon" href="data:image/svg+xml;base64,${icon}">`);
const databaseStart = 'function commitDatabase(next, {allowBrigadeMigration = false, cuttingLedger = null} = {}){';
source = replaceOnce(source, databaseStart, databaseStart + "\n throw Error('Приёмка дерева: запись операций отключена.');");

for (const match of [...source.matchAll(/<script src="([\w.-]+)"><\/script>/g)]) {
  source = replaceOnce(source, match[0], script(await read(match[1])));
}

const start = source.indexOf(' const filteredBranch=');
const end = source.indexOf(' // Итог только по заказам', start);
if (start < 0 || end < 0) throw Error('Legacy tree renderer changed');
const bridge = await readPilot('src/app/legacy-render-bridge.js');
let candidate = source.slice(0, start) + bridge + '\n' + source.slice(end);
candidate = replaceOnce(candidate, '<head>', '<head>' + script(vueChunk.code));
const title = '<title>ОТКОС31 — оригинальный Alzex · Финансы заказа</title>';
candidate = replaceOnce(candidate, title, '<title>ОТКОС31 · Приёмка дерева на Vue 3</title>');
const reference = replaceOnce(source, title, '<title>ОТКОС31 · Эталон дерева заказов</title>');
await mkdir(dist, { recursive: true });
await Promise.all([
  writeFile(resolve(dist, 'index.html'), candidate),
  writeFile(resolve(dist, 'baseline.html'), reference)
]);
