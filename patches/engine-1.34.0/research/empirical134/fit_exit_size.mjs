// Read-only candidate research. Does not modify the source repository.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';

const root=path.resolve(process.argv[2]??new URL('../../',import.meta.url).pathname);
const out=path.resolve(process.argv[3]??path.dirname(new URL(import.meta.url).pathname));
const {Economy}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/engine.mjs')));
const {DEFAULTS,MODEL_VERSION,sanitize}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/parameters.mjs')));
const {exitHazards}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/demography.mjs')));
const profiles=JSON.parse(fs.readFileSync(path.join(root,'research/frozen_engine_v1_33/profiles.json')));
const calibrationSeeds=[2026,9945,17864];
const validationSeeds=[25783,33702,41621,49540,57459];
const bounds=[-2,5];
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const mean=xs=>sum(xs)/xs.length;
const score=cases=>({n:cases.length,MAE:mean(cases.map(x=>Math.abs(x.errorPP))),RMSE:Math.sqrt(mean(cases.map(x=>x.errorPP*x.errorPP))),bias:mean(cases.map(x=>x.errorPP))});
const observation=(e,p,beta)=>{
  const h=exitHazards(e.firms,{...p,exitSizeSensitivity:beta});
  return {expectedEmploymentDeathShare:100*sum(e.firms.map((f,i)=>f.employment*h[i]))/sum(e.firms.map(f=>f.employment)),expectedEnterpriseDeathRate:100*mean(h)};
};
const countries=[],cases=[];
for(const profile of profiles){
  const observed=profile.demographyDiagnostics?.deathEmploymentShare;
  if(!Number.isFinite(observed)){
    countries.push({country:profile.code,status:'unavailable',reason:'No matched 2023 bd_size employment death share in the frozen source snapshot.'});
    continue;
  }
  const p=sanitize({...DEFAULTS,...profile.params});
  const economies=calibrationSeeds.map(seed=>new Economy(p,seed));
  const expected=beta=>mean(economies.map(e=>observation(e,p,beta).expectedEmploymentDeathShare));
  const endpointLow=expected(bounds[0]),endpointHigh=expected(bounds[1]);
  const attainable=observed>=Math.min(endpointLow,endpointHigh)&&observed<=Math.max(endpointLow,endpointHigh);
  let beta=null;
  if(attainable){
    let lo=bounds[0],hi=bounds[1];
    for(let i=0;i<50;i++){
      const mid=(lo+hi)/2;
      if((expected(mid)>observed)===(endpointLow>endpointHigh))lo=mid;else hi=mid;
    }
    beta=(lo+hi)/2;
  }
  const countryCases=[];
  for(const [sample,seeds] of [['calibration',calibrationSeeds],['validation',validationSeeds]]){
    for(const seed of seeds){
      const e=new Economy(p,seed);
      for(const [mapping,sensitivity] of [['baseline',p.exitSizeSensitivity],...(attainable?[['candidate',beta]]:[])]){
        const x={country:profile.code,seed,sample,mapping,exitSizeSensitivity:sensitivity,observedEmploymentDeathShare:observed,...observation(e,p,sensitivity)};
        x.errorPP=x.expectedEmploymentDeathShare-observed;
        countryCases.push(x);cases.push(x);
      }
    }
  }
  const subset=(sample,mapping)=>countryCases.filter(x=>x.sample===sample&&x.mapping===mapping);
  countries.push({country:profile.code,status:attainable?'fitted':'unattainable',observedEmploymentDeathShare:observed,sourceDeathEmploymentFlag:profile.demographyDiagnostics.deathEmploymentFlags??null,
    enterpriseDeathRate:p.exitRate,baselineExitSizeSensitivity:p.exitSizeSensitivity,candidateExitSizeSensitivity:beta,
    attainableCalibrationMeanRangePP:[Math.min(endpointLow,endpointHigh),Math.max(endpointLow,endpointHigh)],
    attainableEndpointEmploymentSharesPP:{atMinus2:endpointLow,at5:endpointHigh},
    calibrationMeanEmploymentDeathShare:attainable?expected(beta):null,
    calibration:{baseline:score(subset('calibration','baseline')),...(attainable?{candidate:score(subset('calibration','candidate'))}:{})},
    validation:{baseline:score(subset('validation','baseline')),...(attainable?{candidate:score(subset('validation','candidate'))}:{})}});
}
const inputs=['research/frozen_engine_v1_33/engine.mjs','research/frozen_engine_v1_33/demography.mjs','research/frozen_engine_v1_33/parameters.mjs','research/frozen_engine_v1_33/profiles.json','research/source_snapshots/business_demography_sizes.json','research/source_snapshots/business_demography.json'].map(file=>{
  const bytes=fs.readFileSync(path.join(root,file));return {file,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
});
const report={createdAt:new Date().toISOString(),modelVersion:MODEL_VERSION,sourceRoot:root,inputs,
  calibrationSeeds,validationSeeds,parameter:'exitSizeSensitivity',bounds,
  objective:'Match mean expected opening-state employment death share across the three declared calibration seeds to the frozen 2023 EMP_DTHR_PC observation. Mean enterprise exit probability continues to equal the existing exitRate by the unchanged exitHazards normalization. No historical or future macro outcome is used.',
  protocol:'Only the existing exitSizeSensitivity parameter changes. Initial stocks, firm sizes, technology draws, aggregate death rates, financial-default logic and every other coefficient remain unchanged. A 50-iteration bisection on the full declared parameter range is used, with no restriction on the fitted sign. Unattainable observations retain the baseline and are reported.',
  aggregate:Object.fromEntries(['calibration','validation'].map(sample=>[sample,Object.fromEntries(['baseline','candidate'].map(mapping=>[mapping,score(cases.filter(x=>x.sample===sample&&x.mapping===mapping))]))])),countries,cases,
  limitations:[
    'These are conditional opening-state expected hazards, not realized future exits or forecasts. The 2023 target was already examined during model development.',
    'Validation seeds assess numerical sensitivity to the synthetic sample. They are not independent historical observations or an untouched time holdout.',
    'The source covers a broad NACE B–S business economy, age TOTAL, and four size classes only. It cannot identify age-specific survival, sector-specific rates, or causal selection by technology or distress.',
    'Capital and opening employment have the same model shares. The calibration is conditional on that common scale and on the unchanged unestimated technology-selection coefficient.',
    'Later firm size changes, arrears and direct financial defaults can move realized total and employment-weighted exit rates away from the opening target.',
    'USA and China have no matched source observations in these snapshots. EU27 is a regional aggregate, not a 28th independent European country.',
    'Before implementation, run central paired macro accuracy and accounting regression gates. Better calibration to this moment does not establish better macro forecasts.'
  ]};
fs.writeFileSync(path.join(out,'exit_size_candidate.json'),JSON.stringify(report,null,2)+'\n');
const cols=['country','status','enterpriseDeathRate','observedEmploymentDeathShare','sourceDeathEmploymentFlag','baselineExitSizeSensitivity','candidateExitSizeSensitivity','attainableMin','attainableMax','calibrationMeanEmploymentDeathShare','baselineValidationMAE','candidateValidationMAE','baselineValidationRMSE','candidateValidationRMSE','candidateValidationBias'];
const rows=countries.map(c=>[c.country,c.status,c.enterpriseDeathRate,c.observedEmploymentDeathShare,c.sourceDeathEmploymentFlag,c.baselineExitSizeSensitivity,c.candidateExitSizeSensitivity,...(c.attainableCalibrationMeanRangePP??[null,null]),c.calibrationMeanEmploymentDeathShare,c.validation?.baseline.MAE,c.validation?.candidate?.MAE,c.validation?.baseline.RMSE,c.validation?.candidate?.RMSE,c.validation?.candidate?.bias]);
fs.writeFileSync(path.join(out,'exit_size_country_values.csv'),[cols,...rows].map(r=>r.map(v=>v??'').join(',')).join('\n')+'\n');
fs.writeFileSync(path.join(out,'exit_size_parameter_patch.json'),JSON.stringify(Object.fromEntries(countries.filter(c=>c.status==='fitted').map(c=>[c.country,{exitSizeSensitivity:c.candidateExitSizeSensitivity}])),null,2)+'\n');
console.log(JSON.stringify({modelVersion:MODEL_VERSION,fitted:countries.filter(c=>c.status==='fitted').length,unavailable:countries.filter(c=>c.status==='unavailable').map(c=>c.country),unattainable:countries.filter(c=>c.status==='unattainable').map(c=>c.country),aggregate:report.aggregate},null,2));
