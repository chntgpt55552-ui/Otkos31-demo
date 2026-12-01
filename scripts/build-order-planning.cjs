// Bundle the shared calculation and PDF modules for classic offline PWA scripts.
const {execFileSync} = require('node:child_process');
const {readFileSync,writeFileSync} = require('node:fs');
const {join} = require('node:path');
const root = join(__dirname, '..');
const path = join(root, 'order-planning-shared.js');
const output = execFileSync(process.env.ESBUILD || 'esbuild', [
  'order-planning-shared.mjs','--bundle','--format=iife','--global-name=OtOrderShared',
  '--target=es2022','--charset=utf8','--legal-comments=none'
], {cwd:root,encoding:'utf8'});
if(process.argv.includes('--check')){
  if(readFileSync(path,'utf8')!==output)throw Error('Run node scripts/build-order-planning.cjs');
}else writeFileSync(path,output);
