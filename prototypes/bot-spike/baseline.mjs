import { Maia3 } from "maia3-js";
import { Chess } from "chess.js";
import { SF, winPct } from "./sf.mjs";
import fs from "fs";
const maia = new Maia3({ modelPath: "models/int8.onnx", intraOpNumThreads: 1, topK: 0 }); await maia.load();
const sf = new SF({Threads:1, Hash:64}); await sf.init();
const pos = JSON.parse(fs.readFileSync("positions.json")).filter((_,i)=>i%2===1).slice(0,150);
const E=[400,600,800,1100,1500,1900];
const r={rand:{pb:0,n:0}}; for(const e of E) r[e]={argBl:0,sampBl:0,t05:0,n:0, hang:0, blCapt:0, blCount:0};
for (const p of pos){
  const mp = await sf.multipv(p.fen, 60, 8); if(!mp.size) continue;
  const best=Math.max(...mp.values()), worst=Math.min(...mp.values()); const bw=winPct(best);
  const legal=new Chess(p.fen).moves({verbose:true});
  const loss = m => bw - winPct(mp.has(m)?mp.get(m):worst);
  r.rand.pb += legal.filter(m=>loss(m.lan)>=20).length/legal.length; r.rand.n++;
  for (const e of E){
    const o = await maia.predict({fen:p.fen, selfElo:e, topK:0});
    let arg=null,ap=-1, pb=0, p05=0, Z=0; const t=[];
    for(const [m,pr] of o.moves){ if(pr>ap){ap=pr;arg=m;} if(loss(m)>=20) pb+=pr; const w=Math.pow(pr,2); t.push([m,w]); Z+=w; }
    for(const [m,w] of t) if(loss(m)>=20) p05+=w/Z;
    const x=r[e]; x.n++; x.argBl += loss(arg)>=20?1:0; x.sampBl+=pb; x.t05+=p05;
    // what kind of blunders: share of blunder probability that is a capture or check
    for(const [m,pr] of o.moves){ if(loss(m)>=20){ const lm=legal.find(z=>z.lan===m); x.blCount+=pr; if(lm && (lm.captured||lm.san.includes('+'))) x.blCapt+=pr; } }
  }
}
const rows=[{elo:'uniform random', blunderPerMove:+(r.rand.pb/r.rand.n).toFixed(3)}];
for(const e of E){const x=r[e]; rows.push({elo:e, sampledT1:+(x.sampBl/x.n).toFixed(3), sampledT05:+(x.t05/x.n).toFixed(3), topMoveOnly:+(x.argBl/x.n).toFixed(3), blundersThatAreCaptureOrCheck:+(x.blCapt/x.blCount).toFixed(2)});}
console.table(rows); fs.writeFileSync('baseline.json', JSON.stringify(rows,null,1)); sf.quit(); process.exit(0);
