const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync,spawnSync}=require('node:child_process');
const script=path.resolve(__dirname,'../scripts/commit-pwa.cjs');
for(const scenario of ['success','wrong branch','staged','untracked','sync failure','check failure','no changes']){
 test(scenario,()=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'otkos-pwa-'));
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
 git('init','-b',scenario==='wrong branch'?'main':'feature/measurement-spec-3');
 git('config','user.email','test@example.invalid');git('config','user.name','Test');
 fs.mkdirSync(path.join(cwd,'scripts'));
 fs.copyFileSync(script,path.join(cwd,'scripts/commit-pwa.cjs'));
 const write=(p,v)=>fs.writeFileSync(path.join(cwd,p),v);
 write('index.html','old');write('sw.js','old');
 write('scripts/sync-pwa.cjs',`const fs=require('node:fs');const check=process.argv.includes('--check');if(${scenario==='sync failure'}|| (check&&${scenario==='check failure'}))process.exit(1);if(!check)fs.copyFileSync('index.html','sw.js');`);
 git('add','.');git('commit','-m','base');const before=git('rev-parse','HEAD');
 if(scenario!=='no changes')write('index.html','new');
 if(scenario==='staged')git('add','index.html');
 if(scenario==='untracked')write('extra.txt','extra');
 const r=spawnSync(process.execPath,['scripts/commit-pwa.cjs','update'],{cwd,encoding:'utf8'});
 if(scenario==='success'){
 assert.equal(r.status,0,r.stderr);assert.notEqual(git('rev-parse','HEAD'),before);
 assert.deepEqual(git('diff-tree','--no-commit-id','--name-only','-r','HEAD').split('\n'),['index.html','sw.js']);
 assert.equal(git('status','--porcelain'),'');
 }else{assert.notEqual(r.status,0);assert.equal(git('rev-parse','HEAD'),before);}
 }finally{fs.rmSync(cwd,{recursive:true,force:true});}
 });
}
