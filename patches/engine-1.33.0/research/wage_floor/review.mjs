import fs from 'node:fs';import assert from 'node:assert/strict';
import {simulate,Economy} from '../../dist/engine.mjs';
import {simulate as previous} from '../frozen_engine_v1_32/engine.mjs';
const root=new URL('../../',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,root)));
const profiles=read('dist/data/profiles.json'),old=read('research/frozen_engine_v1_32/profiles.json'),macro=read('dist/data/macro_external_benchmarks.json').countries;
const gdp=read('research/source_snapshots/gdp_growth_2024_25.json'),extra=read('research/trade_bid_candidates/us_china_gdp_observations.json'),seeds=[2026,9945,17864],rows=[];
let maxResidual=0,steps=0,maxExportError=0;
function growth(p,y){const x=extra.observations.find(x=>x.country===p.code&&x.year===y);if(x)return x.realGDPGrowthPct;const c={freq:'A',unit:'CLV_PCH_PRE',na_item:'B1GQ',geo:p.geo,time:String(y)};if(gdp.id.some(k=>gdp.dimension[k].category.index[c[k]]==null))return null;return gdp.value[gdp.id.reduce((n,k,i)=>n*gdp.size[i]+gdp.dimension[k].category.index[c[k]],0)]??null;}
for(const p of profiles){
 const prior=old.find(x=>x.code===p.code),b=macro[p.code],frozen={...p.params,populationDynamics:0,priceDynamics:0,policyDynamics:0,currencyDynamics:0,foreignPriceGrowth:0,foreignDemandGrowth:0,supplyVolatility:0};
 const fitted=seeds.reduce((s,seed)=>s+new Economy(frozen,seed).step(1,1).exports,0)/3;
 maxExportError=Math.max(maxExportError,Math.abs(fitted-p.params.initialExportSales));assert(Math.abs(fitted-p.params.initialExportSales)<.001);
 for(const [key,v]of Object.entries(prior.params))if(key!=='exportDemand')assert.equal(p.params[key],v,'Original numerical input: '+p.code+'/'+key);
 for(const seed of seeds)for(const [arm,fn,params]of [['prior132',previous,prior.params],['wages_prior_orders',simulate,{...p.params,exportDemand:prior.params.exportDemand}],['release133',simulate,p.params]]){
  const run=fn({...params,periods:40},seed,{snapshots:false});
  for(const r of run.rows){maxResidual=Math.max(maxResidual,r.relativeResidual??0,r.financeResidual??0);assert((r.relativeResidual??0)<1e-8&&(r.financeResidual??0)<1e-8);if(r.t)steps++;}
  rows.push({country:p.code,name:p.name,seed,arm,tfp40:100*((run.rows[40].aggregateTFPLevel/run.rows[0].aggregateTFPLevel)**(1/40)-1),ca40:run.rows[40].currentAccountGDP,years:[2024,2025].map((year,t)=>{const r=run.rows[t+1],before=run.rows[t],actualGDP=growth(p,year),actualCA=b.recentCurrentAccountGDP?.[year]??null,modelGDP=100*(r.output/before.output-1);return{year,modelGDP,actualGDP,gdpError:actualGDP==null?null:modelGDP-actualGDP,modelCA:r.currentAccountGDP,actualCA,caError:actualCA==null?null:r.currentAccountGDP-actualCA};})});
 }
 console.log('Reviewed '+p.code);
}
const summarize=rs=>Object.fromEntries(['gdp','ca'].map(kind=>{const a=rs.flatMap(r=>r.years.map(y=>y[kind+'Error'])).filter(Number.isFinite);return[kind,{n:a.length,RMSE:Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length),MAE:a.reduce((s,x)=>s+Math.abs(x),0)/a.length}];}));
const scores=Object.fromEntries(['prior132','wages_prior_orders','release133'].map(arm=>[arm,{pooled29:summarize(rows.filter(r=>r.arm===arm&&r.country!=='EU27')),EU27:summarize(rows.filter(r=>r.arm===arm&&r.country==='EU27'))}]));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const countries=profiles.map(p=>{const a=rows.filter(r=>r.country===p.code&&r.arm==='release133');return{country:p.code,name:p.name,openingCA:macro[p.code].currentAccountGDP,currentTFP40:mean(a.map(x=>x.tfp40)),currentCA40:mean(a.map(x=>x.ca40)),years:[2024,2025].map((year,t)=>({year,modelCA:mean(a.map(x=>x.years[t].modelCA)),actualCA:a[0].years[t].actualCA,modelGDP:mean(a.map(x=>x.years[t].modelGDP)),actualGDP:a[0].years[t].actualGDP}))};});
const report={createdAt:new Date().toISOString(),status:'PASS',seeds,paths:rows.length,steps,maxResidual,maxExportError,scores,countries,rows,method:'Three arms isolate wage institutions from export-order recalibration. EU27 overlaps members and is excluded from pooled scores. Only the original 2023 export-sales moment was fitted under the existing frozen-opening protocol. Revised 2024/25 data are retrospective diagnostics, not untouched forecast validation; later-vintage projections were already used. No CA sign or TFP ranking is imposed. GDP and CA accuracy can move differently. Causal wage employment effects, inequality, TFP country rankings and long-run external balances remain unvalidated.'};
fs.writeFileSync(new URL('dist/data/release133_review.json',root),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(new URL('dist/release-review-data.mjs',root),'export const RELEASE_REVIEW='+JSON.stringify({...report,rows:undefined})+';\n');
console.log(JSON.stringify({...report,rows:undefined,countries:undefined}));
// Add results inside the existing evidence area; no new page section.
const path=new URL('dist/tfp-audit-view.mjs',root);let source=fs.readFileSync(path,'utf8');
if(!source.includes("import {RELEASE_REVIEW}")){
 source="import {RELEASE_REVIEW} from './release-review-data.mjs';\n"+source;
 source=source.replace('Three common seeds, 40 model years, standard 2023 starting economies, no events.','Three common seeds, 40 model years, standard 2023 starting economies, no events. Earlier columns retain the historical 1.31-to-1.32 study; the final column uses the current wage mechanism and refreshed export orders.');
 source=source.replace('<th>Previous model, 40 years</th><th>Corrected frontier, 40 years</th>','<th>1.31 historical test</th><th>1.32 frontier test</th><th>Current 1.33, 40 years</th>');
 const dollar=String.fromCharCode(36);
 source=source.replace('<td>'+dollar+"{fmt(c.corrected['40'])}</td>",'<td>'+dollar+"{fmt(c.corrected['40'])}</td><td>"+dollar+'{fmt(RELEASE_REVIEW.countries.find(x=>x.country===c.country)?.currentTFP40)}</td>');
 const needle='<a href="./data/tfp_country_review.json" download>Download the complete TFP review</a></details>';
 assert(source.includes(needle));
 const a=scores.prior132.pooled29,b=scores.release133.pooled29;
 const detail='<details class="tfp-explanation" id="wage-external-review"><summary>Wages and current accounts · current release checks</summary><p>The 270-path wage test covers all 30 presets, three common seeds and baseline/higher-floor/stronger-link scenarios. Hourly floors, funded payroll and sector accounts reconcile. 23 published 2023 floor benchmarks are distinguished from a Chinese illustrative assumption and six presets without an added common statutory floor. The 0.8 linkage is an assumption everywhere, not a measured country correlation.</p><p>A separate 270-path three-arm comparison retains prior 1.32, wages with prior export orders, and the full release. Only the original 2023 export-sales moment was recalibrated. In revised 2024/25 retrospective diagnostics, pooled current-account/GDP RMSE moves from '+a.ca.RMSE.toFixed(3)+' to '+b.ca.RMSE.toFixed(3)+' percentage points; GDP-growth RMSE moves from '+a.gdp.RMSE.toFixed(3)+' to '+b.gdp.RMSE.toFixed(3)+'. CA fit improves while GDP fit is slightly worse. EU27 is reported separately to avoid double counting. Every country and signed error is retained.</p><p>This corrects stale calibration and represents wage institutions; it does not demonstrate better general forecasts or causal wage-policy effects. China starts with a surplus but an adverse shock can still produce a deficit. Its large long-run surplus and the USA–Italy TFP ranking remain unvalidated. Pointwise mean CIs describe seed uncertainty inside the model, not empirical validity.</p><p><a href="./data/wage_floor_evidence.json" download>Country wage sources and assumptions</a> · <a href="./data/wage_validation.json" download>Executed wage checks</a> · <a href="./data/release133_review.json" download>All country results and errors</a></p></details>';
 source=source.replace(needle,needle+detail);fs.writeFileSync(path,source);
}
