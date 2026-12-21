// Canonical rank diagnostics only: not actual funded payroll or macro validation.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=path.resolve(process.argv[2]??new URL('../../',import.meta.url).pathname);
const out=path.dirname(new URL(import.meta.url).pathname);
const {uniform,quantile}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/engine.mjs')));
const {giniWeights}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/distribution.mjs')));
const {prepareWageRanks,floorWageRanks,wageRankGini}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/wages.mjs')));
const {DEFAULTS,sanitize}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/parameters.mjs')));
const profiles=JSON.parse(fs.readFileSync(path.join(root,'research/frozen_engine_v1_33/profiles.json')));
const earnings=JSON.parse(fs.readFileSync(path.join(out,'earnings_rank_candidate.json')));
const seeds=[2026,9945,17864,25783,33702,41621,49540,57459];
const sum=xs=>xs.reduce((a,b)=>a+b,0),mean=xs=>sum(xs)/xs.length;
const normal=(seed,i,stream)=>Math.sqrt(-2*Math.log(uniform(seed,-1,i,stream)))*Math.cos(2*Math.PI*uniform(seed,-1,i,stream+1));
const cases=[];
for(const e of earnings.countries.filter(x=>x.status==='derived proxy')){
  const profile=profiles.find(p=>p.code===e.code),p=sanitize({...DEFAULTS,...profile.params});
  for(const seed of seeds){
    const scores=Array.from({length:p.households},(_,i)=>.4*normal(seed,i,14)+Math.sqrt(.84)*normal(seed,i,18));
    for(const [mapping,target] of [['baseline',p.initialIncomeGini],['candidate',e.impliedLognormalEarningsGini]]){
      const weights=giniWeights(scores,target),schedule=prepareWageRanks(weights.map(w=>w*p.households),p.initialMinimumWageMedian);
      const floored=floorWageRanks(schedule.ranks,p.initialMinimumWageMedian).weights;
      const impliedD9D1=quantile(floored,.9)/quantile(floored,.1),rankGini=wageRankGini(floored);
      cases.push({country:e.code,seed,mapping,households:p.households,openingMinimumWageMedian:p.initialMinimumWageMedian,targetRankGini:target,canonicalFlooredRankGini:rankGini,giniTargetError:rankGini-target,
        canonicalFlooredD9D1:impliedD9D1,observedSESD9D1:e.observedD9D1Ratio,logD9D1Error:Math.log(impliedD9D1/e.observedD9D1Ratio),
        latentPreFloorRankGini:wageRankGini(schedule.ranks),actualFundedPayrollMeasured:false});
    }
  }
}
const summary=Object.fromEntries(['baseline','candidate'].map(mapping=>{
  const c=cases.filter(x=>x.mapping===mapping);
  return [mapping,{n:c.length,meanAbsoluteLogD9D1Error:mean(c.map(x=>Math.abs(x.logD9D1Error))),rootMeanSquaredLogD9D1Error:Math.sqrt(mean(c.map(x=>x.logD9D1Error*x.logD9D1Error))),maximumGiniTargetError:Math.max(...c.map(x=>Math.abs(x.giniTargetError)))}];
}));
const countries=earnings.countries.filter(x=>x.status==='derived proxy').map(e=>({country:e.code,
  observedSESD9D1:e.observedD9D1Ratio,impliedSourceLognormalGini:e.impliedLognormalEarningsGini,observedMedianToLognormalPredictedRatio:e.observedMedianToLognormalPredictedRatio,
  ...Object.fromEntries(['baseline','candidate'].map(mapping=>{
    const c=cases.filter(x=>x.country===e.code&&x.mapping===mapping);return [mapping,{meanCanonicalFlooredD9D1:mean(c.map(x=>x.canonicalFlooredD9D1)),meanAbsoluteLogD9D1Error:mean(c.map(x=>Math.abs(x.logD9D1Error)))}];
  }))}));
const report={sourceRoot:root,protocol:'The supplied source quantiles determine one country proxy without tuning any seed. Eight declared seeds are then used to inspect canonical equal-weight hourly ranks after the opening floor at the current synthetic household count.',seeds,summary,countries,cases,
  interpretation:'The Gini of canonical floored ranks is preserved by existing prepareWageRanks. It is not the observed Gini of employee earnings and not the Gini of realized gross payroll. The actual payroll allocation also depends on employment and hours. Matching an implied Gini does not exactly reproduce source D9/D1, and the discrepancy is retained.',
  limitations:['Source is SES2022, not observed2023 or2024/25.', 'A lognormal shape is assumed; source median asymmetry is measured separately.', 'No endogenous simulation paths or future macro outcomes are evaluated. Repeated seeds are numerical checks, not independent historical evidence.']};
fs.writeFileSync(path.join(out,'earnings_proxy_diagnostics.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({summary,worstMedianAsymmetry:Math.min(...countries.map(c=>c.observedMedianToLognormalPredictedRatio))},null,2));
