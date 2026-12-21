import fs from'node:fs';import crypto from'node:crypto';
import{simulate}from'../dist/engine.mjs';import{MODEL_VERSION}from'../dist/parameters.mjs';import{pairedMeanInference}from'../dist/inference.mjs';
import{historicalOpeningReadiness}from'../dist/empirical-validation.mjs';
const root=new URL('../',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,root))),profiles=read('dist/data/profiles.json'),protocol=read('research/empirical134/protocol.json'),seeds=protocol.evaluationSeeds;
const fields=['output','inflation','employmentPopulation','participationRate','investment','currentAccountGDP','incomeGini','netWealthGini','housePriceIndex','publicDeficitGDP','publicDebtGDP'],rows=[];
let paths=0,annualSteps=0;
for(const p of profiles){
 const runs=seeds.map(seed=>simulate({...p.params,periods:8},seed,{snapshots:false}));
 paths+=runs.length;annualSteps+=runs.reduce((sum,run)=>sum+run.rows.length-1,0);
 for(const year of[2027,2028]){
  const t=year-2023,outcomes={};
  for(const key of fields){const stats=pairedMeanInference(runs.map(r=>r.rows[t][key]));outcomes[key]={mean:stats.mean,nSeeds:stats.n,standardError:stats.standardError,seedMeanCI95:[stats.low,stats.high]};}
  rows.push({country:p.code,year,outcomes});
 }
}
const sourceHashes=Object.fromEntries(['dist/engine.mjs','dist/society.mjs','dist/parameters.mjs','dist/data/profiles.json','research/empirical134/accepted_parameter_patch.json'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(new URL(f,root))).digest('hex')]));
const report={modelVersion:MODEL_VERSION,informationCutoff:'2026-12-20',initialEconomyYear:2023,generatedFrom:'Frozen inputs available through20December2026, prepared for later evaluation; not a forecast made in2023.',seedIds:seeds,sourceHashes,rows,observationPolicy:'Do not revise these archived predictions after observing2027/28 outcomes. Score revised observed data with vintage labels; retain this engine and these source hashes. A new model version requires a separate forecast registry.',uncertainty:'Seed-mean intervals condition on this model and these inputs. Five seed pairs are a fragile Monte Carlo approximation and do not include parameter, data or structural uncertainty.',historicalReadiness:historicalOpeningReadiness(null,'2019-12-31'),limitations:['No complete dated historical opening snapshots were supplied, so historical real-time ABM forecast claims remain blocked.','The model is conditioned on a2023 opening and later-vintage source paths. It is not a current2026 observed economy.','Each country-year is one empirical observation; the overlapping EU27 aggregate is evaluated separately.','These conditional simulation levels are reserved predictions, not validated policy recommendations or reliable forecasts.']};
fs.writeFileSync(new URL('dist/data/empirical134_forecasts_20261220.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:'PASS',reservedCountryYears:rows.length,paths,annualSteps,historicalReady:report.historicalReadiness.ready}));
