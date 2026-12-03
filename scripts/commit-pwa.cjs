// Run from repository root: node scripts/commit-pwa.cjs "message"
const {execFileSync}=require('node:child_process');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const message=process.argv[2];
if(!message)throw Error('Commit message required');
if(git('branch','--show-current')!=='feature/measurement-spec-3')throw Error('Wrong branch');
if(git('diff','--cached','--name-only'))throw Error('Index must be empty');
if(git('ls-files','--others','--exclude-standard'))throw Error('Untracked files must be reviewed separately');
execFileSync(process.execPath,['scripts/sync-pwa.cjs'],{stdio:'inherit'});
execFileSync(process.execPath,['scripts/sync-pwa.cjs','--check'],{stdio:'inherit'});
git('add','-u');
if(!git('diff','--cached','--name-only'))throw Error('No changes');
execFileSync('git',['commit','-m',message],{stdio:'inherit'});
