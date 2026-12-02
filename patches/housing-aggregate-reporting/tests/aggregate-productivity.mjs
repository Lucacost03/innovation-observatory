import assert from 'node:assert/strict';
import fs from 'node:fs';
import {aggregateProductivity} from '../dist/aggregate-productivity.mjs';
import {Economy,simulate,runEnsemble} from '../dist/engine.mjs';
import {simulate as priorSimulate} from '../research/frozen_engine_v1_31/engine.mjs';
import {METRICS,metricValue} from '../dist/parameters.mjs';
import {sortedMetricEntries} from '../dist/metric-menu.mjs';
import {SOCIAL_FLOWS} from '../dist/society.mjs';
const profiles=JSON.parse(fs.readFileSync(new URL('../dist/data/profiles.json',import.meta.url)));
const close=(a,b,message)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-9*Math.max(1,Math.abs(a),Math.abs(b)),message+': '+a+'/'+b);
const base={output:100,capital:300,hours:80,capitalShare:.35};
close(aggregateProductivity(200,300,80,base).aggregateTFPLevel,200,'Fixed input output gain');
close(aggregateProductivity(200,600,160,base).aggregateTFPLevel,100,'Proportional inputs and output');
close(aggregateProductivity(100*2**.35,600,80,base).aggregateTFPLevel,100,'Capital input contribution');
close(aggregateProductivity(100*2**.65,300,160,base).aggregateTFPLevel,100,'Labour input contribution');
assert.equal(aggregateProductivity(100,300,0,base).aggregateTFPDefined,0);
assert.equal(aggregateProductivity(100,300,80,base).aggregateTFPGrowthDefined,0);
assert.equal(metricValue({aggregateTFPGrowth:0,aggregateTFPGrowthDefined:0},'aggregateTFPGrowth'),null);
const visible=sortedMetricEntries(METRICS).map(([key])=>key);
for(const key of ['technology','technologyTFPLevel','technologyTFPGrowth','tfpLevel','tfpGrowth','productivity'])assert(!visible.includes(key),'Legacy domestic proxy hidden');
for(const key of ['aggregateTFPLevel','aggregateTFPGrowth','housePriceIndex'])assert(visible.includes(key),'Current aggregate or house-price metric visible');
let paths=0,steps=0,unchangedValues=0,maxGrowthResidual=0,maxSectorResidual=0;
const outcomes=[];
for(const profile of profiles){
 // Controlled price tests: only one demand/supply/financing fundamental changes.
 const priceAt=(stockFactor=1,demandFactor=1,rateOffset=0)=>{
  const e=new Economy({...profile.params,housingDepreciation:0},2026),p=e.p,quote=p.initialPolicyRate+p.mortgageSpread;
  for(const h of e.households)h.housing*=stockFactor;
  e.bank.housing*=stockFactor;e.society.population*=demandFactor;
  const deposits=e.households.map(h=>h.cash),firmCash=e.firms.map(f=>f.cash),flows={...SOCIAL_FLOWS};
  e.society.closeHousing(e,p,flows,quote+rateOffset,1);
  assert.deepEqual(e.households.map(h=>h.cash),deposits,'House valuation creates no household deposits');
  assert.deepEqual(e.firms.map(f=>f.cash),firmCash,'House valuation creates no firm revenue');
  assert.equal(e.lastOutput,100,'House valuation is not GDP');
  return e.society.housingPrice;
 };
 assert(priceAt(1,1.1)>priceAt(),'More demographic housing demand raises price');
 assert(priceAt(1.1)<priceAt(),'More dwelling supply lowers price');
 assert(priceAt(1,1,2)<priceAt(),'Costlier mortgages lower demand target');
 for(const seed of [2026,9945,17864]){
  const old=priorSimulate({...profile.params,periods:40},seed,{snapshots:false}),run=simulate({...profile.params,periods:40},seed,{snapshots:false}),p=run.params;paths++;
  const initial=run.rows[0],alpha=p.tfpCapitalShare/100;
  close(initial.aggregateTFPLevel,100,'Opening aggregate index');
  for(let t=0;t<run.rows.length;t++){
   const row=run.rows[t];
   for(const [key,value] of Object.entries(old.rows[t])){assert.equal(row[key],value,profile.code+' unchanged '+key+' at '+t);unchangedValues++;}
   const previousCapital=t?old.rows[t-1].capital+old.rows[t-1].dormantCapital+old.rows[t-1].housingStock:old.rows[0].capital+old.rows[0].housingStock;
   close(row.aggregateCapitalInput,previousCapital,'Beginning-period total physical capital including dormant and housing');
   close(row.aggregateHoursInput,row.productionHours+row.researchHours,'All paid work included');
   const expected=100*(row.output/initial.output)/((row.aggregateCapitalInput/initial.aggregateCapitalInput)**alpha*(row.effectiveHours/initial.effectiveHours)**(1-alpha));
   close(row.aggregateTFPLevel,expected,'Independent whole-GDP productivity level');
   maxSectorResidual=Math.max(maxSectorResidual,row.relativeResidual??0,row.financeResidual??0);
   if(t){const prior=run.rows[t-1],residual=row.aggregateGDPLogGrowth-row.aggregateTFPLogContribution-row.aggregateCapitalLogContribution-row.aggregateHoursLogContribution;maxGrowthResidual=Math.max(maxGrowthResidual,Math.abs(residual));close(residual,0,'Exact log growth accounting');close(row.aggregateTFPGrowth,100*(row.aggregateTFPLevel/prior.aggregateTFPLevel-1),'Annual aggregate TFP growth');assert(row.housePriceIndex/prior.housePriceIndex>=.85-1e-12&&row.housePriceIndex/prior.housePriceIndex<=1.15+1e-12,'House price safety bounds');steps++;}
  }
  const last=run.rows.at(-1);outcomes.push({country:profile.code,seed,gdp:last.output,aggregateTFP:last.aggregateTFPLevel,capitalIndex:100*last.aggregateCapitalInput/initial.aggregateCapitalInput,hoursIndex:100*last.aggregateHoursInput/initial.aggregateHoursInput,housePrice:last.housePriceIndex});
 }
}
const p=profiles.find(p=>p.code==='ITA').params,r=runEnsemble({params:{...p,periods:8,replications:2},reference:p});
assert.equal(r.scenario[0].aggregateTFPGrowth.median,null);
assert(r.paired.every(x=>x.aggregateTFPLevel===0));
assert(r.inference.effects.aggregateTFPLevel.status==='identicalPairs');
const report={status:'PASS',createdAt:new Date().toISOString(),pairedCases:paths,simulatedPaths:paths*2,steps,unchangedValues,maxGrowthResidual,maxSectorResidual,essentials:41,outcomes,scope:'All previous economic and legacy numeric fields are exactly preserved. The new whole-model TFP is a reporting residual, not an empirically validated causal technology series.'};
fs.writeFileSync(new URL('../research/housing_tfp_1_31/aggregate_validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(new URL('../dist/data/aggregate_productivity_validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,outcomes:undefined}));
