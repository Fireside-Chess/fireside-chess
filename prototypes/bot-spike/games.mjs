import { Maia3 } from "maia3-js";
import { Chess } from "chess.js";
import { SF, winPct } from "./sf.mjs";
import fs from "fs";
const MODE = process.argv[2]; // "ladder" or "anchor"
const N = +process.argv[3] || 30;
const maia = new Maia3({ modelPath: "models/int8.onnx", intraOpNumThreads: 1, topK: 0 }); await maia.load();
const judge = new SF({Threads:1, Hash:64}); await judge.init();
let opp = null;
const toMove = u => ({from:u.slice(0,2), to:u.slice(2,4), ...(u.length>4?{promotion:u[4]}:{})});
async function play(white, black) {
  const c = new Chess(); const moves=[]; const stats={w:{blunders:0,mistakes:0,loss:0,n:0}, b:{blunders:0,mistakes:0,loss:0,n:0}};
  let ev = (await judge.evalFen(c.fen(), 9)).cp;
  while (!c.isGameOver() && moves.length < 300) {
    const side = c.turn(); const pl = side==='w'?white:black; const other = side==='w'?black:white;
    let u;
    if (pl.type==='maia') { const r = await maia.predict({fen:c.fen(), priorMoves: moves.length?moves:undefined, selfElo: pl.elo, oppoElo: other.elo ?? pl.elo, temperature: pl.temp ?? 1, topK:0}); u=r.bestMove; }
    else { const l = await opp.go(c.fen(), `go movetime ${pl.ms}`); u = l.find(x=>x.startsWith("bestmove")).split(" ")[1]; }
    c.move(toMove(u)); moves.push(u);
    let after = c.isCheckmate()? -10000 : (c.isDraw()||c.isStalemate()? 0 : (await judge.evalFen(c.fen(), 9)).cp);
    const loss = Math.max(0, winPct(ev) - winPct(-after)); const s=stats[side];
    s.n++; s.loss+=loss; if (loss>=20) s.blunders++; else if (loss>=10) s.mistakes++;
    ev = after;
  }
  let result;
  if (c.isCheckmate()) result = c.turn()==='w' ? 0 : 1; else if (c.isGameOver()) result = 0.5;
  else { const wcp = c.turn()==='w'? ev : -ev; result = wcp>300?1: wcp<-300?0:0.5; }
  return { result, plies: moves.length, stats, moves, mate: c.isCheckmate(), capped: !c.isGameOver() };
}
const out = [];
let pairs;
if (MODE==='ladder') pairs = [[400,600],[600,800],[800,1100],[1100,1400],[1400,1800],[1800,2200],[400,800]].map(([a,b])=>[{type:'maia',elo:a,name:'M'+a},{type:'maia',elo:b,name:'M'+b}]);
else { opp = new SF({Threads:1, Hash:16, UCI_LimitStrength:'true', UCI_Elo:1320}); await opp.init();
  pairs = [1100,1400,1800,2200].map(e=>[{type:'maia',elo:e,name:'M'+e},{type:'sf',ms:100,elo:1500,name:'SF1320'}]); }
for (const [A,B] of pairs) {
  let scoreA=0; const agg={A:{b:0,m:0,loss:0,n:0},B:{b:0,m:0,loss:0,n:0}}; let plies=0, capped=0, mates=0; let sample=null;
  for (let g=0; g<N; g++) {
    const aWhite = g%2===0; const r = await play(aWhite?A:B, aWhite?B:A);
    const sa = aWhite? r.result : 1-r.result; scoreA += sa;
    const sA = aWhite? r.stats.w : r.stats.b, sB = aWhite? r.stats.b : r.stats.w;
    agg.A.b+=sA.blunders; agg.A.m+=sA.mistakes; agg.A.loss+=sA.loss; agg.A.n+=sA.n; agg.B.b+=sB.blunders; agg.B.m+=sB.mistakes; agg.B.loss+=sB.loss; agg.B.n+=sB.n;
    plies+=r.plies; capped+=r.capped?1:0; mates+=r.mate?1:0; if(!sample && aWhite) sample = r.moves;
  }
  const row = { A:A.name, B:B.name, games:N, scoreA:+(scoreA/N).toFixed(3), blundersPerGameA:+(agg.A.b/N).toFixed(2), blundersPerGameB:+(agg.B.b/N).toFixed(2), mistakesPerGameA:+(agg.A.m/N).toFixed(2), mistakesPerGameB:+(agg.B.m/N).toFixed(2), avgLossA:+(agg.A.loss/agg.A.n).toFixed(2), avgLossB:+(agg.B.loss/agg.B.n).toFixed(2), avgPlies:Math.round(plies/N), mates, capped, sample: sample.join(" ") };
  console.log(JSON.stringify(row)); out.push(row);
  fs.writeFileSync(`games_${MODE}.json`, JSON.stringify(out,null,1));
}
judge.quit(); opp?.quit(); await maia.close(); process.exit(0);
