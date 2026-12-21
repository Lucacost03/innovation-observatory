import fs from'node:fs';import assert from'node:assert/strict';
import{Economy,simulate}from'../dist/engine.mjs';import{simulate as previous}from'../research/frozen_engine_v1_33/engine.mjs';
import{PARAMETERS,MODEL_VERSION,DEFAULTS,sanitize}from'../dist/parameters.mjs';import{restoreConfiguration,resetExperimentConfiguration}from'../dist/configuration.mjs';
const root=new URL('../',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,root))),profiles=read('dist/data/profiles.json'),old=read('research/frozen_engine_v1_33/profiles.json'),patch=read('research/empirical134/accepted_parameter_patch.json'),report=read('research/empirical134/final_review.json'),benchmarks=read('dist/data/household_benchmarks.json');
assert.equal(MODEL_VERSION,'1.34.0');assert(report.decisions.current.eligible,'Final outcome gate failed: '+JSON.stringify(report.decisions.current.breaches));
assert.equal(Object.keys(report.scores.current.pooled29).length,14);
assert.equal(PARAMETERS.filter(p=>!p.readOnly).length,224);
const app=fs.readFileSync(new URL('dist/app.mjs',root),'utf8'),priorApp=fs.readFileSync(new URL('research/frozen_engine_v1_33/app.mjs',root),'utf8');
assert.equal((app.match(/<section\b/g)??[]).length,(priorApp.match(/<section\b/g)??[]).length,'No new page sections');
assert.equal(app.match(/const essentials=\[([\s\S]*?)\];/)[1],priorApp.match(/const essentials=\[([\s\S]*?)\];/)[1],'Essentials unchanged');
const seeds=[25783,33702,41621,49540,57459],wealthRows=[];let parity=0,maxResidual=0,stressPaths=0,stressSteps=0,stockDifference=0;
for(const p of profiles){
 const b=old.find(x=>x.code===p.code),changes=patch[p.code]??{};
 for(const [key,value]of Object.entries(b.params))assert.equal(p.params[key],key in changes?changes[key]:value,p.code+'/'+key);
 if(!Object.keys(changes).length)assert.deepEqual(p.params,b.params,'Untouched country source values');
 for(const seed of seeds){
  const before=new Economy(b.params,seed),after=new Economy(p.params,seed),r=after.initialSnapshot(),s=before.initialSnapshot();
  for(const key of['output','nominalOutput','wages','publicDebt','capital','housingStock','householdMortgageDebt','householdDeposits','initialInflation','initialPolicyRate']){
   if(Number.isFinite(r[key])&&Number.isFinite(s[key])){const d=Math.abs(r[key]-s[key]);stockDifference=Math.max(stockDifference,d);assert(d<1e-9*Math.max(1,Math.abs(s[key])),p.code+' initial '+key);}
  }
  if(benchmarks[p.code]?.netWealthGini!=null&&!benchmarks[p.code]?.wealthFallback)wealthRows.push({country:p.code,seed,observed:benchmarks[p.code].netWealthGini,before:s.netWealthGini,after:r.netWealthGini});
 }
 // At exponent one the implementation is a strict no-op, independently of
 // source-default changes. Every existing numeric row field is compared.
 const before=previous({...b.params,periods:4},2026,{snapshots:false}),after=simulate({...b.params,initialHousingConcentration:1,periods:4},2026,{snapshots:false});
 for(let t=0;t<before.rows.length;t++)for(const [key,value]of Object.entries(before.rows[t]))if(typeof value==='number'){assert.equal(after.rows[t][key],value,p.code+' no-op '+t+'/'+key);parity++;}
 const cfg=resetExperimentConfiguration(p),saved={...cfg,modelVersion:'1.33.0',params:{...sanitize(b.params)},reference:{...sanitize(b.params)},paths:[{key:'diffusion',start:3,end:5,target:.1,mode:'pulse'}],shocks:[],preset:'custom'};
 const restored=restoreConfiguration(saved,profiles).state;assert.equal(restored.paths.length,1);assert.equal(restored.preset,'custom');
 for(const [key,value]of Object.entries(changes))assert.equal(restored.params[key],value,p.code+' migrate '+key);
 if('ownerOccupancy'in changes){saved.params.ownerOccupancy=40.123;assert.equal(restoreConfiguration(saved,profiles).state.params.ownerOccupancy,40.123,'Preserve authored ownership setting');}
 if('loanRatePassThrough'in changes){
  saved.params.loanRatePassThrough=.65;assert.equal(restoreConfiguration(saved,profiles).state.params.loanRatePassThrough,.65,'Preserve authored credit response');
  saved.params.loanRatePassThrough=.5;saved.paths=[{key:'loanRatePassThrough',start:3,end:5,target:.8,mode:'pulse'}];
  const withPath=restoreConfiguration(saved,profiles).state;assert.equal(withPath.params.loanRatePassThrough,.5);assert.deepEqual(withPath.paths,saved.paths,'Preserve scheduled credit response');
 }
 for(const [key,target]of [['foreignDemandGrowth',-2],['retirementAge',Math.max(50,p.params.retirementAge-2)],['policyInflationTarget',3]]){
  const run=simulate({...p.params,periods:10},33702,{snapshots:false,paths:[{key,start:3,end:5,target,mode:'pulse'}]});stressPaths++;stressSteps+=10;
  for(const row of run.rows){maxResidual=Math.max(maxResidual,row.relativeResidual??0,row.financeResidual??0);assert((row.relativeResidual??0)<1e-8&&(row.financeResidual??0)<1e-8);for(const v of Object.values(row))if(typeof v==='number')assert(Number.isFinite(v));assert(row.policyRate>=0&&row.output>0);}
 }
}
const byCountry=[...new Set(wealthRows.map(x=>x.country))].map(country=>{const a=wealthRows.filter(x=>x.country===country),observed=a[0].observed,mean=key=>a.reduce((s,x)=>s+x[key],0)/a.length;return {country,observed,before:mean('before'),after:mean('after'),beforeError:mean('before')-observed,afterError:mean('after')-observed};});
const rmse=key=>Math.sqrt(byCountry.reduce((s,x)=>s+x[key]**2,0)/byCountry.length),failures=byCountry.filter(x=>Math.abs(x.afterError)>1.2*Math.abs(x.beforeError)+1e-12&&Math.abs(x.afterError)-Math.abs(x.beforeError)>.005);
assert(rmse('afterError')<=1.05*rmse('beforeError'));assert.equal(failures.length,0,'Opening net-wealth deterioration');
const seedSD=key=>byCountry.map(c=>{const a=wealthRows.filter(x=>x.country===c.country),mean=a.reduce((s,x)=>s+x[key],0)/a.length;return Math.sqrt(a.reduce((s,x)=>s+(x[key]-mean)**2,0)/a.length);});
const dispersion=Object.fromEntries(['before','after'].map(key=>{const a=seedSD(key);return[key,{nationalTargets:a.length,meanPopulationSeedSD:a.reduce((s,x)=>s+x,0)/a.length,maximumCountrySeedSD:Math.max(...a)}];}));
const wealth={status:'PASS',source:'Retained direct-country HFCS2023 net-wealth references; model-recorded wealth coverage remains a proxy.',countryMeans:byCountry,seedRows:wealthRows,beforeRMSE:rmse('beforeError'),afterRMSE:rmse('afterError'),countryFailures:failures,seedDispersion:dispersion,seedSensitivity:read('research/empirical134/housing_concentration_opening_guard.json').limitations};
fs.writeFileSync(new URL('research/empirical134/final_opening_wealth_guard.json',root),JSON.stringify(wealth,null,2)+'\n');
const result={status:'PASS',presets:30,outcomes:14,parityValues:parity,stockDifference,maxResidual,stressPaths,stressSteps,openingWealthBeforeRMSE:wealth.beforeRMSE,openingWealthAfterRMSE:wealth.afterRMSE,scope:'Current implementation, exact exponent-one parity, preserved initial aggregates, source-default migration, authored settings, 90 stress paths and empirical deterioration gates. Not causal or general forecast validation.'};
fs.writeFileSync(new URL('dist/data/empirical134_validation.json',root),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
