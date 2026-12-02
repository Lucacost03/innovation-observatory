import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Economy,simulate} from '../dist/engine.mjs';
import {simulate as previous} from '../research/frozen_engine_v1_31_reporting/engine.mjs';
import {homeFrontierGrowth} from '../dist/macro-channels.mjs';
import {DEFAULTS,MODEL_VERSION,sanitize} from '../dist/parameters.mjs';
import {restoreConfiguration} from '../dist/configuration.mjs';
const profiles=JSON.parse(fs.readFileSync(new URL('../dist/data/profiles.json',import.meta.url)));
const trial=JSON.parse(fs.readFileSync(new URL('../research/tfp_country_review/trial.json',import.meta.url)));
const close=(a,b,n)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(a),Math.abs(b)),n);
let paths=0,steps=0,maxResidual=0;
for(const profile of profiles){
 const p=sanitize({...DEFAULTS,...profile.params,periods:40});
 const edited={...p,rdBusiness:2.345,retirementAge:63},reference={...p,incomeTax:17.5};
 const saved={modelVersion:'1.31.0',country:profile.code,params:edited,reference,referenceLabel:'Pinned reference',preset:'custom',paths:[{key:'netMigrationRate',start:4,end:4,target:.1,mode:'step'}],shocks:[{type:'policyRate',start:5,duration:2,magnitude:1,recovery:0}]};
 const restored=restoreConfiguration(saved,profiles);
 assert(restored.migrated&&!restored.rebuildPreset,'Prior release inputs migrate without resetting');
 assert.deepEqual(restored.state.params,edited);assert.deepEqual(restored.state.reference,reference);
 assert.deepEqual(restored.state.paths,saved.paths);assert.deepEqual(restored.state.shocks,saved.shocks);
 for(const seed of trial.seeds){
  const run=simulate(p,seed),old=previous(p,seed),expected=trial.rows.find(r=>r.country===profile.code&&r.seed===seed);
  paths+=2;
  assert.deepEqual(run.rows[0],old.rows[0],'Opening observations unchanged');
  for(const t of [1,2])for(const key of ['output','currentAccount'])assert.equal(run.rows[t][key],old.rows[t][key],'Two-year GDP/current-account diagnostic not refitted');
  for(const t of [2,10,20,40]){
   close(run.rows[t].output,expected.candidate[t].gdp,'Implemented correction reproduces the predeclared candidate');
   close(run.rows[t].aggregateTFPLevel,expected.candidate[t].tfp,'Aggregate measure is unchanged');
  }
  for(const r of run.rows){
   assert(Object.values(r).every(Number.isFinite),'Every economic row is finite');
   assert(r.policyRate>=0,'Policy rate zero floor');
   maxResidual=Math.max(maxResidual,r.relativeResidual,r.financeResidual);
   assert(r.relativeResidual<1e-8&&r.financeResidual<1e-8,'Sectors reconcile');
   if(r.t){close(r.nationalSaving-r.grossInvestment,r.currentAccount,'S-I=CA');close(r.netForeignAssetChange,r.currentAccount,'Change in NFA=CA');steps++;}
  }
 }
 // A private outlier must not turn a declared source path into free global knowledge.
 const e=new Economy({...p,publicResearchReturn:0},2026),origin=e.frontier;
 e.firms[0].a=100;
 e.step(1,1);
 close(e.frontier,origin*(1+homeFrontierGrowth(p,1)/100),'Shared frontier follows its declared annual source');
 assert(e.frontier<100,'A private discovery is not instant economy-wide frontier access');
 const fixed=new Economy({...p,domesticForecast:0,frontierGrowth:-1,publicResearchReturn:0},2026),opening=fixed.frontier;
 fixed.step(1,1);close(fixed.frontier,opening*.99,'Negative fixed input is not silently overridden');
}
assert(maxResidual<1e-8);
const report={status:'PASS',modelVersion:MODEL_VERSION,paths,checkedScenarioSteps:steps,maxResidual,priorReleaseSettingsPreserved:true,openingObservationsPreserved:true,scope:'All 30 presets and three common seeds compare implemented/frozen 1.31 paths with the predeclared candidate. Source-path independence, negative-rate input, accounting and 1.31 saved-setting replay verified. Forecast accuracy is not established.'};
fs.writeFileSync(new URL('../dist/data/tfp_frontier_validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
