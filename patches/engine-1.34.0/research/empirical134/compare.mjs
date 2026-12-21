import fs from 'node:fs';import assert from 'node:assert/strict';
import {simulate as baseline} from '../frozen_engine_v1_33/engine.mjs';
import {simulate as candidate} from './trial-engine.mjs';
import {simulate as current} from '../../dist/engine.mjs';
const root=new URL('../../',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,root)));
const profiles=read('research/frozen_engine_v1_33/profiles.json'),protocol=read('research/empirical134/protocol.json'),observations=read('dist/data/empirical134_observations.json');
const patches={firm_exit:read('research/empirical134/exit_size_parameter_patch.json'),earnings_ranks:read('research/empirical134/earnings_rank_parameter_patch.json'),household_tenure:read('research/empirical134/hfcs_tenure_parameter_patch.json'),credit_fit:read('research/empirical134/credit_parameter_patch.json')};
const seeds=protocol.evaluationSeeds,mean=a=>a.reduce((s,x)=>s+x,0)/a.length,horizon=Number(process.env.EMPIRICAL_HORIZON??40);
const requested=process.argv[2]?.split(',')??['baseline','firm_exit','earnings_ranks','household_tenure','credit_fit'];
if(requested.includes('combined'))patches.combined=read('research/empirical134/combined_parameter_patch.json');
if(requested.includes('current'))patches.current=read('research/empirical134/accepted_parameter_patch.json');
let paths=0,steps=0,maxResidual=0;const rows=[],summaries=[],cache=new Map();
const wageLevel=r=>r.wages/(r.aggregateHoursInput*(r.nominalOutput/r.output));
const readMetric=(r,prior,key)=>key==='wageGrowth'?100*(wageLevel(r)/wageLevel(prior)-1):key==='gdpGrowth'?100*(r.output/prior.output-1):key==='investmentGrowth'?(prior.investment>0?100*(r.investment/prior.investment-1):null):r[key];
function verify(run){
 for(const r of run.rows){
  for(const [k,v]of Object.entries(r))if(typeof v==='number')assert(Number.isFinite(v),'Nonfinite '+k);
  maxResidual=Math.max(maxResidual,r.relativeResidual??0,r.financeResidual??0);assert((r.relativeResidual??0)<=1e-8&&(r.financeResidual??0)<=1e-8);
  assert(r.output>0&&r.nominalOutput>0&&r.policyRate>=0&&r.firmCount>=1,'State bound');
  assert(Math.abs(r.nationalSaving-r.grossInvestment-r.currentAccount)<1e-7*Math.max(1,Math.abs(r.nominalOutput)),'S-I=CA');
  if(r.t)assert(Math.abs(r.netForeignAssetChange-r.currentAccount)<1e-7*Math.max(1,Math.abs(r.nominalOutput)),'NFA flow=CA');
 }paths++;steps+=run.rows.length-1;
}
const stockMetrics=['output','nominalOutput','inflation','employmentPopulation','participationRate','wages','consumption','investment','aggregateTFPLevel','currentAccountGDP','privateDebtGDP','publicDebtGDP','publicDeficitGDP','incomeGini','netWealthGini','housePriceIndex','firmCount','entries','exits','ventureFunding'];
for(const p of profiles){
 const byArm={};
 for(const arm of requested){
  const unchanged=arm==='baseline'||!patches[arm]?.[p.code];const params={...p.params,...(patches[arm]?.[p.code]??{}),periods:horizon};
  byArm[arm]=seeds.map(seed=>{
   const key=p.code+'/'+seed;let run;
   if(unchanged&&cache.has(key))run=cache.get(key);
   else{run=(unchanged?baseline:arm==='current'?current:candidate)(params,seed,{snapshots:false});verify(run);if(arm==='baseline')cache.set(key,run);}
   return run;
  });
  for(const o of observations.rows.filter(o=>o.country===p.code)){
   const t=o.year-2023;
   for(const [metric,observed]of Object.entries(o))if(metric!=='country'&&metric!=='year'&&Number.isFinite(observed)){
    const values=byArm[arm].map(run=>readMetric(run.rows[t],run.rows[t-1],metric));
    if(values.every(Number.isFinite)){const predicted=mean(values);rows.push({country:p.code,arm,year:o.year,metric,observed,predicted,error:predicted-observed,nSeeds:values.length});}
   }
  }
  for(const t of [0,1,2,10,40].filter(t=>t<=horizon))summaries.push({country:p.code,arm,t,metrics:Object.fromEntries(stockMetrics.map(k=>[k,mean(byArm[arm].map(r=>r.rows[t][k]))]))});
 }
 console.log('Checked '+p.code,requested.join(','));
}
function score(xs){return {n:xs.length,RMSE:Math.sqrt(mean(xs.map(r=>r.error*r.error))),MAE:mean(xs.map(r=>Math.abs(r.error))),bias:mean(xs.map(r=>r.error))};}
const metrics=[...new Set(rows.map(r=>r.metric))],scores=Object.fromEntries(requested.map(arm=>[arm,Object.fromEntries(['pooled29','EU27'].map(group=>[group,Object.fromEntries(metrics.map(metric=>[metric,score(rows.filter(r=>r.arm===arm&&r.metric===metric&&(group==='EU27'?r.country==='EU27':r.country!=='EU27')))]))]))]));
const decisions={};
for(const arm of requested.filter(x=>x!=='baseline')){
 const breaches=[],countries={};
 for(const group of ['pooled29','EU27'])for(const metric of metrics){const b=scores.baseline?.[group][metric],c=scores[arm][group][metric];if(b?.n&&c.n&&c.RMSE>b.RMSE*(1+protocol.empiricalGate.maximumPooledRMSEIncreasePerOutcome)+1e-12)breaches.push({group,metric,before:b.RMSE,after:c.RMSE,kind:'pooled outcome deterioration'});}
 for(const p of profiles)for(const metric of metrics){
  const a=rows.filter(r=>r.country===p.code&&r.metric===metric),b=score(a.filter(r=>r.arm==='baseline')),c=score(a.filter(r=>r.arm===arm));
  if(!b.n||!c.n)continue;
  (countries[p.code]??={})[metric]={before:b,after:c};
  const absolute=metric==='incomeGini'?.005:protocol.empiricalGate.minimumAbsoluteDeteriorationForCountryGatePP;
  if(c.RMSE>b.RMSE*(1+protocol.empiricalGate.maximumCountryRMSEIncrease)+1e-12&&c.RMSE-b.RMSE>absolute)breaches.push({country:p.code,metric,before:b.RMSE,after:c.RMSE,kind:'country material deterioration'});
 }
 decisions[arm]={eligible:breaches.length===0,breaches,countries};
}
const report={createdAt:new Date().toISOString(),status:'PASS',horizon,paths,annualSteps:steps,maxResidual,protocol,scores,decisions,rows,summaries,observations:observations.coverage,limitations:observations.limitations};
const file=(requested.includes('current')?'final_review':requested.includes('combined')?'combined_review':'candidate_review')+(horizon===40?'':'_short')+'.json';
fs.writeFileSync(new URL('research/empirical134/'+file,root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:'PASS',paths,annualSteps:steps,maxResidual,scores,decisions:Object.fromEntries(Object.entries(decisions).map(([k,v])=>[k,{eligible:v.eligible,breaches:v.breaches}]))}));
