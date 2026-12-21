// Fit one explicitly synthetic household distributional proxy to HFCS2023.
// Calibration uses only the opening net-wealth moment and the declared seeds.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {reallocateOpeningHousing,installHousingConcentrationTrial} from './housing_concentration_trial.mjs';
const root=path.resolve(process.argv[2]??new URL('../../',import.meta.url).pathname);
const out=path.resolve(process.argv[3]??path.dirname(new URL(import.meta.url).pathname));
const {Economy}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/engine.mjs')));
const {Society}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/society.mjs')));
const {DEFAULTS,sanitize,MODEL_VERSION}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/parameters.mjs')));
const {financialWealth}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/finance.mjs')));
const {distributionStats}=await import(pathToFileURL(path.join(root,'research/frozen_engine_v1_33/distribution.mjs')));
const profiles=JSON.parse(fs.readFileSync(path.join(root,'research/frozen_engine_v1_33/profiles.json')));
const benchmarks=JSON.parse(fs.readFileSync(path.join(root,'dist/data/household_benchmarks.json')));
const tenure=JSON.parse(fs.readFileSync(path.join(out,'hfcs_tenure_parameter_patch.json')));
const calibrationSeeds=[2026,9945,17864],validationSeeds=[25783,33702,41621,49540,57459];
const bounds=[0,3],grid=Array.from({length:61},(_,i)=>i/20);
const sum=xs=>xs.reduce((a,b)=>a+b,0),mean=xs=>sum(xs)/xs.length;
const score=cases=>({n:cases.length,MAE:mean(cases.map(x=>Math.abs(x.error))),RMSE:Math.sqrt(mean(cases.map(x=>x.error*x.error))),bias:mean(cases.map(x=>x.error))});
const metric=e=>e.wealthMetrics().netWealthGini;
const stockSummary=e=>({housing:sum(e.households.map(h=>h.housing)),mortgages:sum(e.households.map(h=>h.mortgage)),financialWealth:sum(financialWealth(e.households,e.firms,1)),cash:sum(e.households.map(h=>h.cash)),bonds:sum(e.households.map(h=>h.bonds)),foreignAssets:sum(e.households.map(h=>h.foreignAssets)),pensions:sum(e.households.map(h=>h.pensionValue)),bankTermClaims:sum(e.households.map(h=>h.bankTermClaims)),bankReserves:e.bank.reserves,bankTermFunding:e.bank.termFunding});
const countries=[],cases=[],patch={},curves=[];
let maxStockDifference=0,maxIdentityDifference=0,maxAccountingResidual=0,maxNoOpDifference=0,maxFreshAdapterDifference=0;
for(const profile of profiles){
  const target=benchmarks[profile.code]?.netWealthGini;
  if(!tenure[profile.code]){
    countries.push({country:profile.code,status:'unchanged',reason:Number.isFinite(target)?'No direct national HFCS tenure observation; existing proxy remains unchanged.':'No matched HFCS net-wealth benchmark in this bundle.',targetNetWealthGini:target??null,wealthBenchmarkFallback:benchmarks[profile.code]?.wealthFallback??null});
    continue;
  }
  if(!Number.isFinite(target)||benchmarks[profile.code].wealthFallback)throw Error('Direct national target required for '+profile.code);
  const p=sanitize({...DEFAULTS,...profile.params,...tenure[profile.code]});
  const economies=calibrationSeeds.map(seed=>new Economy(p,seed));
  const expected=exponent=>mean(economies.map(e=>{reallocateOpeningHousing(e,exponent);return metric(e);}));
  const curve=grid.map(exponent=>({exponent,meanOpeningNetWealthGini:expected(exponent)}));
  curves.push({country:profile.code,targetNetWealthGini:target,curve});
  const increases=curve.slice(1).map((x,i)=>x.meanOpeningNetWealthGini-curve[i].meanOpeningNetWealthGini);
  const monotonicIncreasing=increases.every(x=>x>=-1e-12),monotonicDecreasing=increases.every(x=>x<=1e-12);
  // Locate any observed sign-changing intervals; a nonmonotone curve is kept
  // explicit. Select the root closest to the legacy exponent one if necessary.
  const intervals=[];
  for(let i=0;i<curve.length-1;i++){
    const a=curve[i],b=curve[i+1];
    if((a.meanOpeningNetWealthGini-target)*(b.meanOpeningNetWealthGini-target)<=0)intervals.push([a.exponent,b.exponent]);
  }
  const roots=intervals.map(([left,right])=>{
    let lo=left,hi=right,fl=expected(lo)-target;
    for(let i=0;i<50;i++){
      const mid=(lo+hi)/2,fm=expected(mid)-target;
      if(fl*fm<=0)hi=mid;else{lo=mid;fl=fm;}
    }
    return (lo+hi)/2;
  });
  let exponent,status;
  if(roots.length){exponent=roots.sort((a,b)=>Math.abs(a-1)-Math.abs(b-1)||a-b)[0];status='fitted';}
  else{
    const closest=curve.slice().sort((a,b)=>Math.abs(a.meanOpeningNetWealthGini-target)-Math.abs(b.meanOpeningNetWealthGini-target)||Math.abs(a.exponent-1)-Math.abs(b.exponent-1))[0];
    exponent=closest.exponent;status='unattainable-grid-minimum';
  }
  patch[profile.code]={...tenure[profile.code],initialHousingConcentration:exponent};
  const countryCases=[];
  for(const [sample,seeds] of [['calibration',calibrationSeeds],['validation',validationSeeds]])for(const seed of seeds){
    const baseline=new Economy({...DEFAULTS,...profile.params},seed),tenureOnly=new Economy(p,seed),combined=new Economy(p,seed);
    const before=stockSummary(combined),beforeOwnerIds=combined.households.filter(h=>h.housing>0).map(h=>h.id),beforeBorrowerIds=combined.households.filter(h=>h.mortgage>0).map(h=>h.id);
    const allocation=reallocateOpeningHousing(combined,exponent),after=stockSummary(combined);
    for(const key of Object.keys(before))maxStockDifference=Math.max(maxStockDifference,Math.abs(after[key]-before[key]));
    if(JSON.stringify(beforeOwnerIds)!==JSON.stringify(combined.households.filter(h=>h.housing>0).map(h=>h.id))||JSON.stringify(beforeBorrowerIds)!==JSON.stringify(combined.households.filter(h=>h.mortgage>0).map(h=>h.id)))maxIdentityDifference++;
    maxAccountingResidual=Math.max(maxAccountingResidual,combined.check().relativeResidual);
    const noOp=new Economy(p,seed),beforeNoOp=noOp.householdSnapshot();reallocateOpeningHousing(noOp,1);
    for(const key of ['housing','mortgages','wealth','netWealth','pensions'])for(let i=0;i<beforeNoOp[key].length;i++)maxNoOpDifference=Math.max(maxNoOpDifference,Math.abs(beforeNoOp[key][i]-noOp.householdSnapshot()[key][i]));
    // Verify that the process-local initializer adapter produces exactly the
    // same opening state as the direct allocation used during fitting.
    const restore=installHousingConcentrationTrial(Society,()=>exponent);
    let fresh;try{fresh=new Economy(p,seed);}finally{restore();}
    maxFreshAdapterDifference=Math.max(maxFreshAdapterDifference,Math.abs(metric(fresh)-metric(combined)));
    const net=combined.householdSnapshot().netWealth,stats=distributionStats(net);
    for(const [mapping,e] of [['baseline',baseline],['tenureOnly',tenureOnly],['combined',combined]]){
      const row={country:profile.code,seed,sample,mapping,targetNetWealthGini:target,openingNetWealthGini:metric(e),initialHousingConcentration:mapping==='combined'?exponent:1,ownerCount:e.households.filter(h=>h.housing>0).length,borrowerCount:e.households.filter(h=>h.mortgage>0).length,...stockSummary(e)};
      row.error=row.openingNetWealthGini-target;
      if(mapping==='combined')Object.assign(row,{openingMortgageShare:e.society.openingMortgageShare,borrowerCollateral:allocation.collateral,negativeNetWealthHouseholdCount:net.filter(x=>x<0).length,netWealthGiniDefined:stats.giniDefined});
      cases.push(row);countryCases.push(row);
    }
  }
  countries.push({country:profile.code,status,initialHousingConcentration:exponent,targetNetWealthGini:target,sourceCountry:benchmarks[profile.code].wealthSourceCountry,wealthBenchmarkFallback:false,
    ownerOccupancy:tenure[profile.code].ownerOccupancy,mortgagedOwnerShare:tenure[profile.code].mortgagedOwnerShare,
    attainableGridMeanRange:[Math.min(...curve.map(x=>x.meanOpeningNetWealthGini)),Math.max(...curve.map(x=>x.meanOpeningNetWealthGini))],
    endpointMeans:{at0:curve[0].meanOpeningNetWealthGini,at3:curve.at(-1).meanOpeningNetWealthGini},monotonicIncreasing,monotonicDecreasing,rootCount:roots.length,
    meanCalibrationNetWealthGini:expected(exponent),meanCalibrationTargetResidual:expected(exponent)-target,
    calibration:Object.fromEntries(['baseline','tenureOnly','combined'].map(mapping=>[mapping,score(countryCases.filter(x=>x.sample==='calibration'&&x.mapping===mapping))])),
    validation:Object.fromEntries(['baseline','tenureOnly','combined'].map(mapping=>[mapping,score(countryCases.filter(x=>x.sample==='validation'&&x.mapping===mapping))])),
    allSeeds:Object.fromEntries(['baseline','tenureOnly','combined'].map(mapping=>[mapping,score(countryCases.filter(x=>x.mapping===mapping))]))});
}
const covered=new Set(Object.keys(patch));
const inputFiles=['research/frozen_engine_v1_33/engine.mjs','research/frozen_engine_v1_33/society.mjs','research/frozen_engine_v1_33/finance.mjs','research/frozen_engine_v1_33/distribution.mjs','research/frozen_engine_v1_33/parameters.mjs','research/frozen_engine_v1_33/profiles.json','dist/data/household_benchmarks.json','research/source_snapshots/HFCS_Statistical_Tables_Wave_2023_October_2026.xlsx'];
const inputs=inputFiles.map(file=>{const b=fs.readFileSync(path.join(root,file));return {file,bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')};});
const aggregate=Object.fromEntries(['calibration','validation','allSeeds'].map(sample=>[sample,Object.fromEntries(['baseline','tenureOnly','combined'].map(mapping=>[mapping,score(cases.filter(x=>(sample==='allSeeds'||x.sample===sample)&&x.mapping===mapping))]))]));
const report={createdAt:new Date().toISOString(),modelVersion:MODEL_VERSION,sourceRoot:root,inputs,calibrationSeeds,validationSeeds,parameter:'initialHousingConcentration',bounds,
  objective:'Match mean opening recorded-net-wealth Gini across the three declared calibration seeds to the existing direct-national HFCS2023 netWealthGini target, conditional on observed household tenure counts. No future macro outcome is used.',
  protocol:'Keep all gross financial, housing and mortgage stocks fixed; keep the existing richest-financial-household owner identities and middle-earnings-band borrower identities under the empirical counts. Housing is H/n + (H-H*ownerCount/n)*ownership^exponent/sum(owner ownership^exponent). Reallocate mortgages over the same borrowers proportionally to their new housing and recalculate openingMortgageShare. Search a fixed0.05 grid on[0,3], bisect any sign-changing bracket50times and choose the root nearest the legacy exponent1. Unattainable targets are reported without claiming a match.',
  aggregate,countries,cases,curves,parameterPatch:patch,
  invariants:{maxAbsoluteAggregateStockDifference:maxStockDifference,ownerOrBorrowerIdentityMismatches:maxIdentityDifference,maxRelativeAccountingResidual:maxAccountingResidual,maxExponentOneNoOpDifference:maxNoOpDifference,maxProcessLocalInitializerVsDirectFitGiniDifference:maxFreshAdapterDifference},
  limitations:[
    'The exponent is a synthetic distributional proxy fitted to one marginal wealth moment. It is not an observed housing–financial-wealth copula or a microdata estimate.',
    'The target is broader HFCS net wealth. The model omits original unpriced private-business/bank ownership and some non-housing real assets; its pension asset coverage also differs from the survey. The fitted exponent can absorb these scope differences.',
    'Observed tenure and net-wealth moments are from the2023 HFCS wave with country-specific reference periods; they are not uniformly calendar-year2023.',
    'Owner and borrower selection rules remain assumed, as does the income–financial-wealth rank correlation. Any-debt incidence by income is not treated as mortgage incidence.',
    'Holding household counts fixed, changing house concentration changes individual collateral and debt service. Later mortgage funding and macro paths need separate regression and multi-outcome accuracy checks.',
    'Validation seeds assess synthetic sampling sensitivity, not independent historical observations or an untouched time holdout. The opening HFCS target is an inspected calibration target.',
    'Eight presets without direct national tenure data remain unchanged, including the euro-area-fallback EU27 preset and USA/China.'
  ]};
fs.writeFileSync(path.join(out,'housing_concentration_candidate.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(out,'household_combined_parameter_patch.json'),JSON.stringify(patch,null,2)+'\n');
const cols=['country','status','targetNetWealthGini','ownerOccupancy','mortgagedOwnerShare','initialHousingConcentration','attainableMin','attainableMax','meanCalibrationNetWealthGini','meanCalibrationTargetResidual','baselineValidationRMSE','tenureOnlyValidationRMSE','combinedValidationRMSE','baselineValidationMAE','tenureOnlyValidationMAE','combinedValidationMAE','combinedValidationBias'];
const csv=[cols,...countries.filter(c=>covered.has(c.country)).map(c=>[c.country,c.status,c.targetNetWealthGini,c.ownerOccupancy,c.mortgagedOwnerShare,c.initialHousingConcentration,...c.attainableGridMeanRange,c.meanCalibrationNetWealthGini,c.meanCalibrationTargetResidual,c.validation.baseline.RMSE,c.validation.tenureOnly.RMSE,c.validation.combined.RMSE,c.validation.baseline.MAE,c.validation.tenureOnly.MAE,c.validation.combined.MAE,c.validation.combined.bias])].map(r=>r.map(x=>x??'').join(',')).join('\n')+'\n';
fs.writeFileSync(path.join(out,'housing_concentration_country_values.csv'),csv);
console.log(JSON.stringify({fitted:countries.filter(c=>c.status==='fitted').length,unattainable:countries.filter(c=>c.status.startsWith('unattainable')).map(c=>c.country),aggregate,invariants:report.invariants,range:[Math.min(...Object.values(patch).map(x=>x.initialHousingConcentration)),Math.max(...Object.values(patch).map(x=>x.initialHousingConcentration))]},null,2));
