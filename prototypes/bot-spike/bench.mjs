import { Maia3 } from "maia3-js";
import { Chess } from "chess.js";
import fs from "fs";
const t0=performance.now();
const ref = new Maia3({ modelPath: "models/fp32.onnx", intraOpNumThreads: 4, topK: 0 });
await ref.load(); console.log("fp32 load ms", (performance.now()-t0).toFixed(0));
// make positions via self-play
const pos=[];
for (let g=0; g<8; g++){
  const c=new Chess(); const moves=[];
  while(!c.isGameOver() && moves.length<120){
    const r=await ref.predict({fen:c.fen(), priorMoves: moves.slice(-8).length?undefined:undefined, selfElo: 800+g*150, temperature:1, topK:0});
    pos.push({fen:c.fen(), elo:800+g*150});
    c.move(r.bestMove.length>4?{from:r.bestMove.slice(0,2),to:r.bestMove.slice(2,4),promotion:r.bestMove[4]}:{from:r.bestMove.slice(0,2),to:r.bestMove.slice(2,4)});
    moves.push(r.bestMove);
  }
}
fs.writeFileSync("positions.json", JSON.stringify(pos));
console.log("positions", pos.length);
const sample = pos.filter((_,i)=>i%3===0).slice(0,200);
const refOut = [];
for (const p of sample) refOut.push(await ref.predict({fen:p.fen, selfElo:p.elo, topK:0}));
function kl(a,b){let s=0;for(const [m,pa] of a.moves){const pb=b.moves.get(m)??1e-9; if(pa>0) s+=pa*Math.log(pa/Math.max(pb,1e-9));}return s;}
for (const v of (process.env.V||"fp32,fp16,int8").split(",")) for (const th of [1,4]) {
  const t1=performance.now();
  const m = new Maia3({ modelPath:`models/${v}.onnx`, intraOpNumThreads: th, topK: 0, graphOptimizationLevel: v==="fp16"?"basic":"all" });
  await m.load(); const lt=performance.now()-t1;
  for (let i=0;i<5;i++) await m.predict({fen:sample[i].fen, selfElo:1500, topK:0});
  let times=[], agree=0, klsum=0;
  for (let i=0;i<sample.length;i++){ const s=performance.now(); const r=await m.predict({fen:sample[i].fen, selfElo:sample[i].elo, topK:0}); times.push(performance.now()-s);
    if (r.bestMove===refOut[i].bestMove) agree++; klsum+=kl(refOut[i], r); }
  times.sort((a,b)=>a-b);
  console.log(JSON.stringify({v, th, loadMs:Math.round(lt), median:+times[times.length>>1].toFixed(1), p95:+times[Math.floor(times.length*0.95)].toFixed(1), top1Agree:(agree/sample.length).toFixed(3), meanKL:(klsum/sample.length).toFixed(4)}));
  await m.close();
}
