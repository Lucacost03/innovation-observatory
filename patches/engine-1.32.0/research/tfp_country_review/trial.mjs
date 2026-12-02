import fs from 'node:fs';
import {simulate as before} from '../../research/frozen_engine_v1_31_reporting/engine.mjs';
const engine=new URL('../../research/frozen_engine_v1_31_reporting/engine.mjs',import.meta.url),candidate=new URL('../../dist/tfp-frontier-trial.mjs',import.meta.url);
const source=fs.readFileSync(engine,'utf8'),from='this.frontier=Math.max(...newA,this.frontier*(1+homeTFPGrowth/100+p.publicResearchReturn*publicNonBusiness/(Math.max(this.lastOutput,1e-9)*price)));';
if(!source.includes(from))throw Error('Trial source mismatch');
fs.writeFileSync(candidate,source.replace(/from (['"])\.\//g,'from $1../research/frozen_engine_v1_31_reporting/').replace(from,'this.frontier*=1+homeTFPGrowth/100+p.publicResearchReturn*publicNonBusiness/(Math.max(this.lastOutput,1e-9)*price);'));
const profiles=JSON.parse(fs.readFileSync(new URL('../../dist/data/profiles.json',import.meta.url)));
const rows=[],seeds=[2026,9945,17864];let maxResidual=0;
try{
 const {simulate:after}=await import(candidate.href);
 for(const profile of profiles)for(const seed of seeds){
  const pair={country:profile.code,seed,historicalTFPGrowth:profile.params.observedTFPGrowth};
  for(const [name,fn]of [['before',before],['candidate',after]]){
   const run=fn({...profile.params,periods:40},seed);pair[name]={};
   for(const t of [2,10,20,40]){const r=run.rows[t],base=run.rows[0];pair[name][t]={gdp:r.output,tfp:r.aggregateTFPLevel,tfpCAGR:100*((r.aggregateTFPLevel/base.aggregateTFPLevel)**(1/t)-1),technology:r.technologyTFPLevel,capital:r.aggregateCapitalInput,hours:r.aggregateHoursInput,humanCapital:r.humanCapitalIndex};}
   for(const r of run.rows)maxResidual=Math.max(maxResidual,r.relativeResidual??0,r.financeResidual??0);
  }
  rows.push(pair);
 }
}finally{fs.unlinkSync(candidate);}
const average=a=>a.reduce((s,x)=>s+x,0)/a.length;
const countries=profiles.map(p=>({country:p.code,historical:p.params.observedTFPGrowth,...Object.fromEntries(['before','candidate'].map(mode=>[mode,Object.fromEntries([2,10,20,40].map(t=>[t,average(rows.filter(r=>r.country===p.code).map(r=>r[mode][t].tfpCAGR))]))]))}));
const report={createdAt:new Date().toISOString(),trial:'Keep the shared domestic frontier on its declared OECD/fixed-growth path, with existing public-research increment; remove the automatic maximum across private firms. Private innovation, peer learning, foreign adoption and selection remain.',seeds,paths:rows.length*2,maxResidual,countries,rows,scope:'Conditional 2023-origin model diagnosis and software/accounting test. Historical growth comparisons are plausibility screens, not forecast errors or untouched validation. No coefficient or country ranking is fitted.'};
fs.writeFileSync(new URL('trial.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({paths:report.paths,maxResidual,countries:report.countries}));
