// Copies only the integrity-checked program shell. No settings, orders, DB exports or source tree.
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, mkdtempSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
if(!process.argv[2])throw Error('node gateway/stage-program.mjs <path-to-new-web-directory>');
const dest=resolve(process.argv[2]);
if(existsSync(dest))throw Error('Use an empty new destination. Nothing was replaced.');
execFileSync(process.execPath,['scripts/sync-pwa.cjs','--check'],{cwd:root});
const worker=readFileSync(join(root,'sw.js'),'utf8');
const entries=JSON.parse(worker.split('const ASSETS=')[1].split(';')[0]);
const files=new Map([['sw.js',worker]]);
for(const [url,hash] of entries){
 const path=url==='./'?'index.html':url;
 if(!/^[a-zA-Z0-9._-]+\.(js|html|png|svg|webmanifest)$/.test(path)||files.has(path))throw Error('Unexpected resource');
 const bytes=readFileSync(join(root,path));
 if(hash!=='sha256-'+createHash('sha256').update(bytes).digest('base64'))throw Error('Digest failed for '+path);
 files.set(path,bytes);
}
if(!files.has('shared-orders.js'))throw Error('Missing client');
mkdirSync(dirname(dest),{recursive:true});
const tmp=mkdtempSync(join(dirname(dest),'.program-'));
for(const [path,bytes] of files)writeFileSync(join(tmp,path),bytes,{flag:'wx'});
renameSync(tmp,dest);
console.log('Staged',files.size,'files for /program/ ·',worker.split('\n')[0]);
