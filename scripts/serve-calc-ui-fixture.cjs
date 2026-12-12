// Local, isolated browser trial. No deployed origin or working database is used.
const { execFileSync }=require('node:child_process');
const { createServer }=require('node:http');
const { join }=require('node:path');
const { buildTestPwa }=require('./package-test-pwa.cjs');
const repo=join(__dirname,'..');
let fixture;
const key='otkos31_orders_alzex_one_journal_v1';
const contentTypes={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json',webmanifest:'application/manifest+json',png:'image/png',svg:'image/svg+xml',txt:'text/plain'};
const literal=value=>JSON.stringify(value).replace(/</g,'\\u003c');

let origin,assets;
const http=createServer((req,res)=>{
 if(!assets||req.headers.host!==new URL(origin).host||req.method!=='GET'){
  res.writeHead(404).end();return;
 }
 if(req.url==='/start'){
  res.writeHead(200,{'Content-Type':contentTypes.html,'Cache-Control':'no-store'}).end(
   '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<title>ОТКОС31 — учебный расчёт R04</title><h1>Учебный расчёт R04</h1>'+
   '<p>В этом окне используются только синтетические суммы и замеры. Проводить операции для проверки расчёта не нужно.</p>'+
   '<button type="button" id="start">Открыть в программе</button><p id="status" role="status"></p><script>'+
   'document.getElementById("start").onclick=()=>{try{const key='+literal(key)+';'+
   'if(localStorage.getItem(key)===null&&localStorage.getItem(key+"-previous-good")===null){'+
   'localStorage.setItem(key,JSON.stringify('+literal(fixture)+'));'+
   '}location.assign("/");}catch{document.getElementById("status").textContent="Не удалось открыть хранилище браузера.";}}</script>');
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
  fixture=JSON.parse(read('tests/fixtures/calc-ui-r04.json'));
  assets=buildTestPwa(read,{origin,sha});
  console.log(origin+'/start');
 }catch(error){console.error(error.message);process.exitCode=1;http.close();}
});
