// How does Maia3's move choice change with the rating input?
import { Maia3 } from "maia3-js";
import { SF, winPct } from "./sf.mjs";
import fs from "fs";
const maia = new Maia3({ modelPath: "models/int8.onnx", intraOpNumThreads: 2, topK: 0 }); await maia.load();
const sf = new SF({Threads:2, Hash:128}); await sf.init();
const pos = JSON.parse(fs.readFileSync("positions.json")).filter((_,i)=>i%2===0).slice(0,300);
const ELOS=[0,200,400,500,600,700,800,900,1000,1100,1200,1400,1600,1800,2000,2200,2500,3000];
const agg = Object.fromEntries(ELOS.map(e=>[e,{expLoss:0, pBlunder:0, pMistake:0, top1Best:0, n:0, entropy:0}]));
const top1 = Object.fromEntries(ELOS.map(e=>[e,[]]));
let done=0;
for (const p of pos) {
  const mp = await sf.multipv(p.fen, 40, 9);
  if (mp.size===0) continue;
  const bestCp = Math.max(...mp.values()); const worst = Math.min(...mp.values());
  const bestW = winPct(bestCp);
  for (const e of ELOS) {
    const r = await maia.predict({ fen: p.fen, selfElo: e, oppoElo: e, topK: 0 });
    let el=0, pb=0, pm=0, H=0, argm=null, argp=-1;
    for (const [m,pr] of r.moves) { const cp = mp.has(m)? mp.get(m) : worst; const loss = bestW - winPct(cp); el += pr*loss; if (loss>=20) pb+=pr; if (loss>=10) pm+=pr; if(pr>0) H-=pr*Math.log2(pr); if(pr>argp){argp=pr;argm=m;} }
    const a=agg[e]; a.expLoss+=el; a.pBlunder+=pb; a.pMistake+=pm; a.entropy+=H; a.n++; a.top1Best += (mp.has(argm) && mp.get(argm)===bestCp)?1:0; top1[e].push(argm);
  }
  if(++done%50===0) console.error("done",done);
}
const out=[];
for (const e of ELOS){ const a=agg[e]; out.push({elo:e, expWinPctLossPerMove:+(a.expLoss/a.n).toFixed(2), pBlunderPerMove:+(a.pBlunder/a.n).toFixed(4), pMistakePerMove:+(a.pMistake/a.n).toFixed(4), entropyBits:+(a.entropy/a.n).toFixed(2), top1IsBest:+(a.top1Best/a.n).toFixed(3), top1SameAs1100: +(top1[e].filter((m,i)=>m===top1[1100][i]).length/top1[e].length).toFixed(3)}); }
console.table(out); fs.writeFileSync("policy_sweep.json", JSON.stringify(out,null,1));
sf.quit(); await maia.close();
