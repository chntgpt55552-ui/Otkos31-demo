// Local, isolated browser trial. No deployed origin or working database is used.
const { execFileSync }=require('node:child_process');
const { createServer }=require('node:http');
const { join }=require('node:path');
const { buildTestPwa }=require('./package-test-pwa.cjs');
const repo=join(__dirname,'..');
const contentTypes={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json',webmanifest:'application/manifest+json',png:'image/png',svg:'image/svg+xml',txt:'text/plain'};

let origin,assets;
const http=createServer((req,res)=>{
 if(!assets||req.headers.host!==new URL(origin).host||req.method!=='GET'){
  res.writeHead(404).end();return;
 }
 if(req.url==='/start'){
  res.writeHead(302,{Location:'/','Cache-Control':'no-store'}).end();
  return;
 }
 const name=req.url==='/'?'index.html':req.url.slice(1);
 if(!assets.has(name)){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':contentTypes[name.split('.').at(-1)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(assets.get(name));
});
http.listen(0,'127.0.0.1',()=>{
 try{
  origin='http://127.0.0.1:'+http.address().port;
  const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim();
  const read=name=>execFileSync('git',['show',sha+':'+name],{cwd:repo,maxBuffer:4*1024*1024});
  assets=buildTestPwa(read,{origin,sha});
  console.log(origin+'/');
 }catch(error){console.error(error.message);process.exitCode=1;http.close();}
});
