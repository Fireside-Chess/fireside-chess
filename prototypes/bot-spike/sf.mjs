import { spawn } from "child_process";
export class SF {
  constructor(opts={}) {
    this.p = spawn("/usr/games/stockfish"); this.buf=""; this.waiters=[]; this.lines=[];
    this.p.stdout.on("data", d => { this.buf += d; let i; while ((i=this.buf.indexOf("\n"))>=0) { const l=this.buf.slice(0,i).trim(); this.buf=this.buf.slice(i+1); this.lines.push(l); for (const w of [...this.waiters]) if (w.pred(l)) { this.waiters.splice(this.waiters.indexOf(w),1); w.res(this.lines); this.lines=[]; } } });
    this.opts=opts;
  }
  send(c){ this.p.stdin.write(c+"\n"); }
  wait(pred){ return new Promise(res=>this.waiters.push({pred,res})); }
  async init(){ this.send("uci"); await this.wait(l=>l==="uciok"); for (const [k,v] of Object.entries(this.opts)) this.send(`setoption name ${k} value ${v}`); this.send("isready"); await this.wait(l=>l==="readyok"); this.lines=[]; }
  async go(fen, cmd, moves) { this.lines=[]; this.send(`position fen ${fen}${moves?" moves "+moves.join(" "):""}`); this.send(cmd); const lines = await this.wait(l=>l.startsWith("bestmove")); return lines; }
  // eval from side-to-move POV in cp (mate -> +-10000)
  static parseScore(line){ const m=line.match(/score (cp|mate) (-?\d+)/); if(!m) return null; return m[1]==="cp"? +m[2] : (+m[2]>0? 10000-+m[2] : -10000-+m[2]); }
  async evalFen(fen, depth=10){ const lines=await this.go(fen, `go depth ${depth}`); let s=null, best=null; for (const l of lines){ if(l.startsWith("info") && l.includes(" pv ") && !l.includes("upperbound") && !l.includes("lowerbound")) s=SF.parseScore(l); if(l.startsWith("bestmove")) best=l.split(" ")[1]; } return {cp:s, best}; }
  async multipv(fen, n, depth){ this.send(`setoption name MultiPV value ${n}`); const lines=await this.go(fen, `go depth ${depth}`); this.send(`setoption name MultiPV value 1`); const res=new Map(); for (const l of lines){ const m=l.match(/ depth (\d+) .*multipv (\d+) .*? pv (\S+)/); if(m && +m[1]===depth){ res.set(m[3], SF.parseScore(l)); } } return res; }
  quit(){ this.send("quit"); }
}
export const winPct = cp => 50 + 50*(2/(1+Math.exp(-0.00368208*Math.max(-1500,Math.min(1500,cp))))-1);
