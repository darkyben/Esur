import { genomeFor } from '../src/ai/genomes';
import { playGame } from '../src/ai/play';
import { botOrders } from '../src/ai/bot';
import { createGame, resolveTurn, viewFor, sanitize } from '../src/engine/engine';
for (const mapId of ['japon','bretagne2','tremac','taiwan']) for (const mode of ['collines','conquete'] as const) {
  const g = genomeFor(mode); let t=0; const t0=performance.now(); let nul=0;
  for (let i=0;i<20;i++){ const r=playGame([g,g,g,g],i,{mapId,mode,creep:true}); t+=r.turns; if(r.state.winner===null) nul++; }
  const ms=performance.now()-t0; console.log(mapId,mode,'ms/partie',(ms/20).toFixed(0),'tours',t/20,'ms/tour',(ms/t).toFixed(2),'nul',nul);
}
let s=createGame(4,1,{mapId:'bretagne2',mode:'conquete'}); const g=genomeFor('conquete');
for(let k=0;k<10;k++) s=resolveTurn(s,[0,1,2,3].map(p=>sanitize(s,p,botOrders(viewFor(s,p),g,Math.random))),false).state;
const T=(n:string,f:()=>void)=>{for(let i=0;i<200;i++)f();const a=performance.now();for(let i=0;i<500;i++)f();console.log(n,((performance.now()-a)/500).toFixed(3),'ms')};
const v=viewFor(s,0),os=[0,1,2,3].map(p=>botOrders(viewFor(s,p),g,Math.random));
T('view',()=>{viewFor(s,0)});T('bot',()=>{botOrders(v,g,Math.random)});T('sanitize',()=>{sanitize(s,0,os[0])});T('resolve',()=>{resolveTurn(s,os,false)});
