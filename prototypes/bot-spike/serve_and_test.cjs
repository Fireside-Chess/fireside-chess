const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'page');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.onnx':'application/octet-stream','.json':'application/json'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0])==='/'?'index.html':decodeURIComponent(q.url.split('?')[0]));
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();} r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','content-length':d.length});r.end(d);});}).listen(8123, "127.0.0.1"); // local only: this test server does no path checks
(async()=>{
 const b=await chromium.launch();
 for (const rate of (process.env.RATES||'1,4,6').split(',').map(Number)) for (const variant of (process.env.VARS||'int8,fp16').split(',')) {
  const p=await b.newPage(); p.on('console',m=>{if(m.type()==='error')console.log('console:',m.text())}); p.on('pageerror',e=>console.log('pageerror',e.message));
  const cdp=await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate',{rate});
  await p.goto('http://localhost:8123/');
  await p.selectOption('#variant',variant);
  await p.click('#go');
  await p.waitForFunction(()=>!document.querySelector('#go').disabled && document.querySelector('#log').textContent.length>0,null,{timeout:400000});
  const res=await p.evaluate(()=>window.__results);
  console.log(JSON.stringify({rate,variant,...res, device:undefined}));
  if(rate===1&&variant==='int8') await p.screenshot({path:'page_shot.png',fullPage:true});
  await p.close();
 }
 await b.close(); srv.close();
})();
