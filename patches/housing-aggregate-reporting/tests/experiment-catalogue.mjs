import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ADDITIONAL_PRESETS,EFFECT_CATEGORIES,createCatalogueExperiment,catalogueEntries,presetCategory} from '../dist/experiment-catalogue.mjs';
import {DEFAULTS,PARAMETERS,MODEL_VERSION,sanitize} from '../dist/parameters.mjs';
import {simulate,validateTimeline,effectiveParameters} from '../dist/engine.mjs';
import {validateShocks,shockValues} from '../dist/shocks.mjs';
import {experimentInputs} from '../dist/scenario-inputs.mjs';
import {restoreConfiguration} from '../dist/configuration.mjs';

const profiles=JSON.parse(fs.readFileSync(new URL('../dist/data/profiles.json',import.meta.url)));
const close=(a,b,message)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(a),Math.abs(b)),message+': '+a+'/'+b);
const keys=Object.keys(ADDITIONAL_PRESETS),categories=new Set(EFFECT_CATEGORIES.map(c=>c.key));
assert.equal(keys.length,36);
assert.equal(new Set(Object.values(ADDITIONAL_PRESETS).map(d=>d.label)).size,keys.length);
assert.equal(createCatalogueExperiment('custom',DEFAULTS),null);
let schedules=0,steps=0,paths=0,changedCases=0,maxRelativeResidual=0,maxSavingResidual=0,maxForeignResidual=0;
const cases=[],nonbindingCases=[];
for(const profile of profiles){
 const initial=sanitize({...DEFAULTS,...profile.params});
 for(const [key,d] of Object.entries(ADDITIONAL_PRESETS)){
  const before=structuredClone(initial),plan=createCatalogueExperiment(key,initial);
  assert.deepEqual(initial,before,'Building an example must not mutate initial or reference settings');
  assert(categories.has(d.category));
  assert(d.title.length>15&&d.description.length>70);
  assert.equal(presetCategory(key,d),d.category);
  assert(plan.paths.length+plan.shocks.length>0,'Every example supplies filled assumptions');
  assert.deepEqual(validateTimeline(plan.paths),plan.paths);
  assert.deepEqual(validateShocks(plan.shocks),plan.shocks);
  const p={...initial,...plan.initialOverrides};
  for(const k of d.requires)assert.equal(p[k],1,'Required mechanism enabled');
  for(const y of [0,1,2,3]){
   assert.deepEqual(effectiveParameters(p,y,plan.paths),p,'No early parameter change');
   assert.deepEqual(shockValues(y,plan.shocks),shockValues(y,[]),'No early shock');
  }
  for(const path of plan.paths){
   assert.notEqual(path.target,p[path.key],profile.code+' '+key+' must have a nonzero preset change');
   close(effectiveParameters(p,4,plan.paths)[path.key],path.target,'Change active from year four');
   if(path.mode==='pulse')assert.equal(effectiveParameters(p,7,plan.paths)[path.key],p[path.key],'Pulse ends after year six');
  }
  for(const row of experimentInputs(p,plan.paths,plan.shocks)){
   assert(row.label&&row.effects&&row.timing&&row.assumption,'Assumptions, effects and timing are filled');
   assert(!row.effects.includes('—'),'No missing numerical values');
  }
  const saved={modelVersion:MODEL_VERSION,country:profile.code,params:p,reference:initial,referenceLabel:'Pinned country reference',preset:key,paths:plan.paths,shocks:plan.shocks};
  const restored=restoreConfiguration(JSON.parse(JSON.stringify(saved)),profiles);
  assert(!restored.rebuildPreset);
  assert.deepEqual(restored.state.paths,plan.paths);
  assert.deepEqual(restored.state.shocks,plan.shocks);
  assert.equal(restored.state.preset,key);
  assert.deepEqual(restored.state.reference,initial,'Reference stays pinned through saved-settings replay');
  schedules++;
 }
}
// All bounds are valid even when a user has set an initial parameter to its edge.
for(const bound of ['min','max']){
 const p=Object.fromEntries(PARAMETERS.map(d=>[d.key,d[bound]]));
 for(const key of keys){const plan=createCatalogueExperiment(key,p);validateTimeline(plan.paths);validateShocks(plan.shocks);}
}
for(const key of ['populationDynamics','housingEnabled','educationEnabled','financialMarket']){
 const p={...DEFAULTS,[key]:0};
 for(const [name,d] of Object.entries(ADDITIONAL_PRESETS).filter(([,d])=>d.requires.includes(key))){
  const plan=createCatalogueExperiment(name,p);
  assert.equal(plan.initialOverrides[key],1);
  assert.equal(p[key],0,'Required switches do not mutate caller');
 }
}
const catalogue={...ADDITIONAL_PRESETS,custom:{label:'Custom experiment'}};
assert.equal(catalogueEntries(catalogue).length,36);
assert(catalogueEntries(catalogue,'population').every(([,d])=>d.category==='population'));
assert(catalogueEntries(catalogue,'all','MIGRATION').length>=3);
assert(catalogueEntries(catalogue,'all','migration human').some(([key])=>key==='skilledMigration'));
assert.equal(catalogueEntries(catalogue,'innovation','unfindableword').length,0);
assert.equal(catalogueEntries(catalogue,'all','   ').length,36);

// Common-seed controls isolate interventions. Every added example is exercised
// through actual economic transactions in four materially different economies.
for(const code of ['ITA','EU27','USA','CHN'])for(const seed of [2026,9945]){
 const profile=profiles.find(p=>p.code===code),initial=sanitize({...DEFAULTS,...profile.params,periods:20});
 const baseline=simulate(initial,seed);paths++;
 for(const key of keys){
  const plan=createCatalogueExperiment(key,initial),run=simulate({...initial,...plan.initialOverrides},seed,plan);paths++;
  assert.deepEqual(run.rows.slice(0,4),baseline.rows.slice(0,4),code+' '+key+' has no effect before year four');
  if(JSON.stringify(run.rows.slice(4))!==JSON.stringify(baseline.rows.slice(4)))changedCases++;
  else nonbindingCases.push({country:code,seed,example:key});
  for(const row of run.rows){
   for(const [metric,v] of Object.entries(row))if(typeof v==='number')assert(Number.isFinite(v),code+' '+key+' '+metric+' finite');
   assert(row.policyRate>=0,'No negative nominal policy rate');
   assert(row.output>0&&row.capital>=0&&row.populationMillions>0,'Positive output, capital and population');
   const scale=Math.max(1,row.nominalOutput??row.output);
   for(const residual of ['relativeResidual','financeResidual'])assert(Math.abs(row[residual])<1e-8,code+' '+key+' '+residual);
   maxRelativeResidual=Math.max(maxRelativeResidual,Math.abs(row.relativeResidual),Math.abs(row.financeResidual));
   if(row.t){
    close(row.nationalSaving-row.grossInvestment,row.currentAccount,'S − I = CA');
    close(row.netForeignAssetChange,row.currentAccount,'Change in NFA = CA');
    assert(Math.abs(row.savingIdentityResidual)/scale<1e-8);
    maxSavingResidual=Math.max(maxSavingResidual,Math.abs(row.savingIdentityResidual));
    maxForeignResidual=Math.max(maxForeignResidual,Math.abs(row.netForeignAssetResidual));
    steps++;
   }
  }
  const last=run.rows.at(-1),control=baseline.rows.at(-1);
  cases.push({country:code,seed,example:key,finalRealGDPEffect:100*(last.output/control.output-1),finalPopulationEffect:100*(last.populationMillions/control.populationMillions-1)});
 }
}
const report={status:'PASS',createdAt:new Date().toISOString(),newExamples:36,countryPresets:profiles.length,validatedSchedules:schedules,simulatedPaths:paths,changedCases,checkedSteps:steps,maxRelativeResidual,maxSavingResidual,maxForeignResidual,nonbindingCases,scope:'Preset configuration, saved-setting replay, timing and accounting verification. Existing equations and empirical inputs are unchanged. These illustrative interventions are not empirical effect estimates or forecast validation.',cases};
fs.writeFileSync(new URL('../research/experiment_catalogue_validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,cases:undefined}));
