const {readFileSync,writeFileSync,mkdirSync} = require('node:fs');
const {join,dirname,resolve} = require('node:path');
const {execFileSync} = require('node:child_process');

const root = join(__dirname, '..');
const commit = execFileSync('git',['rev-parse','--short=12','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const output = resolve(process.argv[2] || `OTKOS31_CHAT_LAB_${commit}.html`);
const dir = join(root, 'chat-lab');
const css = readFileSync(join(dir,'lab.css'),'utf8');
const js = execFileSync(process.env.ESBUILD || 'esbuild', [
  join(dir,'app.mjs'),'--bundle','--format=iife','--target=es2022','--charset=utf8','--legal-comments=none'
], {cwd:root,encoding:'utf8'});
const html = readFileSync(join(dir,'index.html'),'utf8')
  .replace('<html lang="ru">',`<html lang="ru" data-build="${commit}">`)
  .replace('<link rel="stylesheet" href="./lab.css">', () => '<style>\n'+css+'</style>')
  .replace('<script type="module" src="./app.mjs"></script>', ()=>
    '<script defer>window.addEventListener("DOMContentLoaded", () => {\n'+js.replace(/<\/script/gi,'<\\/script')+'\n});</script>');

if (/<script[^>]+src=|<link[^>]+stylesheet/i.test(html)) throw Error('Standalone build contains external resources');
mkdirSync(dirname(output),{recursive:true});
writeFileSync(output,html);
console.log(output);
