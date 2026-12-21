// Reproduce fixed-seed, opening-source-only feasibility and guard decisions.
// This script never imports current model code or reads future macro outcomes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const out=path.resolve(process.argv[2]??path.dirname(new URL(import.meta.url).pathname));
const input=path.join(out,'housing_concentration_candidate.json'),bytes=fs.readFileSync(input),research=JSON.parse(bytes);
const countryCodes=research.countries.filter(c=>c.status!=='unchanged').map(c=>c.country);
const fitted=new Set(research.countries.filter(c=>c.status==='fitted').map(c=>c.country));
const thresholds={aggregateRMSEMaximumRatio:1.05,countryRelativeErrorIncrease:0.20,countryAbsoluteErrorIncrease:0.005};
const sum=xs=>xs.reduce((a,b)=>a+b,0),mean=xs=>sum(xs)/xs.length;
const rms=xs=>Math.sqrt(mean(xs.map(x=>x*x)));
const modes=['baseline','tenureOnly','all22Research','strictFit','openingGuarded'];
const subset=(country,sample,mapping)=>research.cases.filter(c=>c.country===country&&(sample==='allSeeds'||c.sample===sample)&&c.mapping===mapping);
const actualMapping=(country,mode,eligible)=>mode==='baseline'?'baseline':mode==='tenureOnly'?'tenureOnly':mode==='all22Research'?'combined':eligible.has(country)?'combined':'baseline';
const numericalSummary=cases=>{
  const g=cases.map(x=>x.openingNetWealthGini),center=mean(g);
  return {seedCount:cases.length,meanOpeningNetWealthGini:center,targetNetWealthGini:cases[0].targetNetWealthGini,meanError:center-cases[0].targetNetWealthGini,
    absoluteMeanError:Math.abs(center-cases[0].targetNetWealthGini),perSeedMAE:mean(cases.map(x=>Math.abs(x.error))),perSeedRMSE:rms(cases.map(x=>x.error)),
    populationSeedStandardDeviation:Math.sqrt(mean(g.map(x=>(x-center)**2))),seedMinimum:Math.min(...g),seedMaximum:Math.max(...g)};
};
const worsens=(candidate,baseline)=>candidate.absoluteMeanError>baseline.absoluteMeanError*(1+thresholds.countryRelativeErrorIncrease)&&candidate.absoluteMeanError-baseline.absoluteMeanError>thresholds.countryAbsoluteErrorIncrease;
const strictFailures=[];
for(const code of countryCodes){
  const b=numericalSummary(subset(code,'validation','baseline'));
  const s=numericalSummary(subset(code,'validation',fitted.has(code)?'combined':'baseline'));
  if(worsens(s,b))strictFailures.push(code);
}
const eligible=new Set([...fitted].filter(code=>!strictFailures.includes(code)));
const strictPatch=Object.fromEntries([...fitted].map(code=>[code,research.parameterPatch[code]]));
const eligiblePatch=Object.fromEntries([...eligible].map(code=>[code,research.parameterPatch[code]]));
const countries=research.countries.map(c=>{
  if(c.status==='unchanged')return {...c,rootStatus:'unchanged-no-direct-national-tenure-target'};
  const row={country:c.country,fitStatus:c.status,rootStatus:!fitted.has(c.country)?'rejected-unattainable-opening-target':strictFailures.includes(c.country)?'rejected-opening-country-guard':'eligible-opening-guard',
    targetNetWealthGini:c.targetNetWealthGini,ownerOccupancy:c.ownerOccupancy,mortgagedOwnerShare:c.mortgagedOwnerShare,initialHousingConcentration:c.initialHousingConcentration,
    sourceCountry:c.sourceCountry,attainableCalibrationMeanRange:c.attainableGridMeanRange,meanCalibrationTargetResidual:c.meanCalibrationTargetResidual,
    calibration:{},validation:{},allSeeds:{}};
  for(const sample of ['calibration','validation','allSeeds'])for(const mode of modes){
    const applicable=mode==='strictFit'?fitted:eligible;
    row[sample][mode]=numericalSummary(subset(c.country,sample,actualMapping(c.country,mode,applicable)));
  }
  for(const mode of ['tenureOnly','all22Research','strictFit','openingGuarded']){
    const b=row.validation.baseline,x=row.validation[mode];
    row.validation[mode].absoluteMeanErrorIncrease=x.absoluteMeanError-b.absoluteMeanError;
    row.validation[mode].relativeAbsoluteMeanErrorIncrease=b.absoluteMeanError>0?x.absoluteMeanError/b.absoluteMeanError-1:null;
    row.validation[mode].countryGuardFailure=worsens(x,b);
  }
  return row;
});
const direct=countries.filter(c=>c.fitStatus);
const aggregate=Object.fromEntries(['calibration','validation','allSeeds'].map(sample=>[sample,Object.fromEntries(modes.map(mode=>{
  const entries=direct.map(c=>c[sample][mode]);
  return [mode,{nationalTargets:entries.length,RMSEOfNationalSeedMeans:rms(entries.map(x=>x.meanError)),MAEOfNationalSeedMeans:mean(entries.map(x=>x.absoluteMeanError)),biasOfNationalSeedMeans:mean(entries.map(x=>x.meanError)),meanPopulationSeedStandardDeviation:mean(entries.map(x=>x.populationSeedStandardDeviation)),maximumCountrySeedStandardDeviation:Math.max(...entries.map(x=>x.populationSeedStandardDeviation))}];
}))]));
const guards=Object.fromEntries(['strictFit','openingGuarded'].map(mode=>{
  const b=aggregate.validation.baseline,x=aggregate.validation[mode],failures=direct.filter(c=>c.validation[mode].countryGuardFailure).map(c=>c.country);
  return [mode,{aggregateRMSEPass:x.RMSEOfNationalSeedMeans<=thresholds.aggregateRMSEMaximumRatio*b.RMSEOfNationalSeedMeans,countryFailures:failures,
    passes:x.RMSEOfNationalSeedMeans<=thresholds.aggregateRMSEMaximumRatio*b.RMSEOfNationalSeedMeans&&failures.length===0,
    RMSEChangePct:100*(x.RMSEOfNationalSeedMeans/b.RMSEOfNationalSeedMeans-1),MAEChangePct:100*(x.MAEOfNationalSeedMeans/b.MAEOfNationalSeedMeans-1)}];
}));
let maxStockDifference=0,ownerCountMismatches=0,borrowerCountMismatches=0;
const fixedStockKeys=['housing','mortgages','financialWealth','cash','bonds','foreignAssets','pensions','bankTermClaims','bankReserves','bankTermFunding'];
for(const code of eligible)for(const sample of ['calibration','validation'])for(const candidate of subset(code,sample,'combined')){
  const tenure=subset(code,sample,'tenureOnly').find(x=>x.seed===candidate.seed);
  for(const key of fixedStockKeys)maxStockDifference=Math.max(maxStockDifference,Math.abs(candidate[key]-tenure[key]));
  if(candidate.ownerCount!==tenure.ownerCount)ownerCountMismatches++;
  if(candidate.borrowerCount!==tenure.borrowerCount)borrowerCountMismatches++;
}
const report={createdAt:new Date().toISOString(),researchInput:{filename:path.basename(input),sha256:crypto.createHash('sha256').update(bytes).digest('hex')},sourceInputs:research.inputs,
  calibrationSeeds:research.calibrationSeeds,validationSeeds:research.validationSeeds,thresholds,
  protocol:'Fit initialHousingConcentration only on the three declared calibration seeds and the frozen HFCS opening net-wealth target. First retain strict numerical roots in[0,3]. Then reject a whole country tenure/concentration vector if its validation-seed-mean absolute opening-target error worsens by both>20% and>0.005 Gini relative to the original baseline. Keep the entire vector unchanged for all infeasible or rejected countries. No exponent is retuned on validation seeds. No future macro error is used for selection.',
  interpretation:'Every national source Gini is one inspected opening calibration target. Means across synthetic seeds estimate the model mapping; seeds are not independent historical observations. Per-seed RMSE and seed dispersion are separately reported rather than treating each seed as another observed country.',
  strictFitCountryCodes:[...fitted],strictFitOpeningGuardFailures:strictFailures,eligibleCountryCodes:[...eligible],unchangedCountryCodes:countries.filter(c=>c.rootStatus!=='eligible-opening-guard').map(c=>c.country),
  aggregate,guards,countries,eligibleParameterPatch:eligiblePatch,
  eligibleSubsetStockChecks:{maxAbsoluteAggregateStockDifferenceFromTenureOnly:maxStockDifference,fixedStockKeys,ownerCountMismatches,borrowerCountMismatches,
    fullResearchOwnerOrBorrowerIdentityMismatches:research.invariants.ownerOrBorrowerIdentityMismatches,
    fullResearchMaxRelativeAccountingResidual:research.invariants.maxRelativeAccountingResidual,
    fullResearchMaxExponentOneNoOpDifference:research.invariants.maxExponentOneNoOpDifference,
    fullResearchMaxProcessLocalInitializerVsDirectFitGiniDifference:research.invariants.maxProcessLocalInitializerVsDirectFitGiniDifference},
  limitations:research.limitations,
  nextGate:'Only the eligible11-country opening-guard subset is a candidate for central macro/wage/accounting evaluation. Passing this opening guard is not release acceptance or forecast validation.'};
fs.writeFileSync(path.join(out,'household_strict_fit_parameter_patch.json'),JSON.stringify(strictPatch,null,2)+'\n');
fs.writeFileSync(path.join(out,'household_opening_guarded_parameter_patch.json'),JSON.stringify(eligiblePatch,null,2)+'\n');
fs.writeFileSync(path.join(out,'housing_concentration_opening_guard.json'),JSON.stringify(report,null,2)+'\n');
const headers=['country','fitStatus','rootStatus','targetNetWealthGini','initialHousingConcentration','ownerOccupancy','mortgagedOwnerShare','calibrationTargetResidual','baselineValidationMeanGini','strictValidationMeanGini','openingGuardedValidationMeanGini','baselineValidationMeanError','strictValidationMeanError','openingGuardedValidationMeanError','strictAbsoluteErrorIncrease','strictRelativeErrorIncrease','strictCountryGuardFailure','baselineValidationSeedSD','strictValidationSeedSD'];
const rows=direct.map(c=>[c.country,c.fitStatus,c.rootStatus,c.targetNetWealthGini,c.initialHousingConcentration,c.ownerOccupancy,c.mortgagedOwnerShare,c.meanCalibrationTargetResidual,c.validation.baseline.meanOpeningNetWealthGini,c.validation.strictFit.meanOpeningNetWealthGini,c.validation.openingGuarded.meanOpeningNetWealthGini,c.validation.baseline.meanError,c.validation.strictFit.meanError,c.validation.openingGuarded.meanError,c.validation.strictFit.absoluteMeanErrorIncrease,c.validation.strictFit.relativeAbsoluteMeanErrorIncrease,c.validation.strictFit.countryGuardFailure,c.validation.baseline.populationSeedStandardDeviation,c.validation.strictFit.populationSeedStandardDeviation]);
fs.writeFileSync(path.join(out,'housing_concentration_root_decisions.csv'),[headers,...rows].map(r=>r.map(x=>x??'').join(',')).join('\n')+'\n');
if(eligible.size!==11||!report.guards.openingGuarded.passes)throw Error('The declared eligible subset did not reproduce the opening guard.');
console.log(JSON.stringify({strictFitCountries:fitted.size,strictFailures,eligibleCountries:eligible.size,validation:aggregate.validation,guards,eligibleSubsetStockChecks:report.eligibleSubsetStockChecks},null,2));
