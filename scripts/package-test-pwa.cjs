// Stage the verified service-worker asset list for the phone test deployment.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const root=path.join(__dirname,'..');
const output=path.resolve(process.argv[2]||'phone-release');
const files=JSON.parse(fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/^const ASSETS=([\s\S]*?);\n/m)[1]);
const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
for(const [url,integrity] of files){
 const name=url==='./'?'index.html':url;
 if(!/^[\w.-]+$/.test(name))throw Error('Недопустимый путь '+name);
 const contents=fs.readFileSync(path.join(root,name));
 if('sha256-'+createHash('sha256').update(contents).digest('base64')!==integrity)throw Error('Неверный хеш '+name);
 fs.mkdirSync(output,{recursive:true});
 fs.writeFileSync(path.join(output,name),contents);
}
fs.copyFileSync(path.join(root,'sw.js'),path.join(output,'sw.js'));
fs.writeFileSync(path.join(output,'BUILD.txt'),sha+'\n');
console.log(output);
