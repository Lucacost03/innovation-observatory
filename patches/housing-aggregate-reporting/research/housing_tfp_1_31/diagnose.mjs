import fs from 'node:fs';
import {simulate,Economy} from '../../dist/engine.mjs';
const profiles=JSON.parse(fs.readFileSync(new URL('../../dist/data/profiles.json',import.meta.url)));
const seeds=[2026,9945,17864];
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
const correlations=(a,b)=>{const ma=a.reduce((s,x)=>s+x,0)/a.length,mb=b.reduce((s,x)=>s+x,0)/b.length;let n=0,da=0,db=0;for(let i=0;i<a.length;i++){n+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)**2;db+=(b[i]-mb)**2;}return da>0&&db>0?n/Math.sqrt(da*db):null;};
const results=[];let maxResidual=0;
for(const p of profiles){
 const runs=seeds.map(seed=>simulate({...p.params,periods:40},seed,{snapshots:false}));
 const metrics={};
 for(const t of [2,10,40])metrics[t]=Object.fromEntries(['output','goodsOutput','technologyTFPLevel','tfpLevel','productionHours','capital','utilization','employment','housePriceIndex','housingStock','populationIndex','humanCapitalIndex'].map(key=>[key,median(runs.map(r=>r.rows[t][key]))]));
 const correlationsBySeed=runs.map(r=>correlations(r.rows.slice(1).map((x,t)=>100*(x.output/r.rows[t].output-1)),r.rows.slice(1).map(x=>x.technologyTFPGrowth)));
 const e=new Economy(p.params,seeds[0]);
 for(const r of runs)for(const row of r.rows)maxResidual=Math.max(maxResidual,row.relativeResidual??0);
 const result={country:p.code,historicalTFPGrowth:p.params.observedTFPGrowth,opening:{goods:e.initialGoods,capital:runs[0].rows[0].capital,productionHours:e.initialResearchPayroll/e.wage,initialIncome:p.params.initialIncome},metrics,correlationsBySeed};
 results.push(result);
 console.log(JSON.stringify({country:p.code,gdp40:metrics[40].output,technology40:metrics[40].technologyTFPLevel,residualTFP40:metrics[40].tfpLevel,housing40:metrics[40].housePriceIndex}));
}
const report={createdAt:new Date().toISOString(),engineVersion:'1.31.0',seeds,periods:40,paths:results.length*seeds.length,maxResidual,results,scope:'Conditional model diagnosis, not an empirical forecast-accuracy test. Annual growth correlations use one time series per seed and are descriptive.'};
fs.writeFileSync(new URL('diagnosis.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:'PASS',paths:report.paths,maxResidual}));
