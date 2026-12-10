import assert from 'node:assert/strict';import fs from 'node:fs';
import {Economy} from '../dist/engine.mjs';
import {advanceRealWage,prepareWageRanks,wageRankGini,wageCostMultiplier,floorWageRanks,weightedMedian} from '../dist/wages.mjs';
import {metricValue} from '../dist/parameters.mjs';
const close=(a,b,label='')=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(a),Math.abs(b)),label+': '+a+' / '+b);
close(advanceRealWage(1,1.1,1,0),1,'No transmission');close(advanceRealWage(1,1.1,1,1),1.1,'Full transmission');
const prior=advanceRealWage(1,1.1,1,.8);close(advanceRealWage(prior,1.1,1.1,0),prior,'Do not erase past gains');close(advanceRealWage(prior,1.21,1.1,1),prior*1.1,'Only new gains');
for(const ratio of [0,25.96,40,47.3,55.7,67.9,100]){
 const raw=[.1,.3,.5,.7,1,1.5,2,4],a=prepareWageRanks(raw,ratio);
 close(wageCostMultiplier(a,ratio),1,'Opening institution not counted twice');
 close(wageRankGini(floorWageRanks(a.ranks,ratio).weights),wageRankGini(raw),'Opening rank Gini');
 assert(wageCostMultiplier(a,Math.min(100,ratio+10))>=1-1e-10);assert(wageCostMultiplier(a,0)<=1+1e-10);
}
const profiles=JSON.parse(fs.readFileSync(new URL('../dist/data/profiles.json',import.meta.url))),evidence=JSON.parse(fs.readFileSync(new URL('../dist/data/wage_floor_evidence.json',import.meta.url)));
assert.deepEqual(evidence.statusCounts,{observed:23,assumed:1,design:6});
let paths=0,steps=0,maxResidual=0,maxPayrollResidual=0,minimumFloorSlack=Infinity;const outcomes=[];
for(const profile of profiles){
 const source=evidence.countries.find(x=>x.country===profile.code);assert.equal(profile.params.minimumWageMedian,source.value);assert.equal(profile.provenance.minimumWageMedian.status,source.status);assert.equal(profile.provenance.wageAdjustment.status,'assumed');if(source.status==='observed')assert.equal(source.year,2023);
 for(const seed of [2026,9945,17864])for(const name of ['baseline','higher_floor','stronger_link']){
  const e=new Economy(profile.params,seed),opening=e.initialSnapshot();close(opening.wages,e.p.laborShare);assert.equal(metricValue(opening,'realHourlyWageGrowth'),null);
  const changes=name==='higher_floor'?[{key:'minimumWageMedian',start:5,end:5,target:Math.min(100,Math.max(60,e.p.minimumWageMedian+15)),mode:'step'}]:name==='stronger_link'?[{key:'wageAdjustment',start:5,end:5,target:1,mode:'step'}]:[];
  let last;
  for(let t=1;t<=20;t++){
   last=e.step(t,t,changes,[]);steps++;maxResidual=Math.max(maxResidual,last.relativeResidual,last.financeResidual);
   assert(last.relativeResidual<1e-8&&last.financeResidual<1e-8);close(last.nationalSaving-last.grossInvestment,last.currentAccount,'S-I=CA');close(last.netForeignAssetChange,last.currentAccount,'Delta NFA=CA');
   const payroll=e.workerGrossPayroll.reduce((s,x)=>s+x,0);maxPayrollResidual=Math.max(maxPayrollResidual,Math.abs(payroll-last.wages));close(payroll,last.wages,'Funded payroll');
   const rates=e.households.map((h,i)=>h.paidHours>1e-10?e.workerGrossPayroll[i]/h.paidHours:0),masses=e.households.map(h=>h.paidHours>1e-10?h.employed:0),median=weightedMedian(rates,masses);
   if(median>0)for(let i=0;i<rates.length;i++)if(masses[i]>0){const slack=100*rates[i]/median-last.minimumWageMedian;minimumFloorSlack=Math.min(minimumFloorSlack,slack);assert(slack>-.000001,'Hourly/FTE floor; part-time pay is proportional to hours');}
   assert(last.policyRate>=0);assert(Object.values(last).every(Number.isFinite));
  }
  paths++;outcomes.push({country:profile.code,seed,scenario:name,gdp:last.output,employment:last.employment,incomeGini:last.incomeGini,tfp:last.aggregateTFPLevel,currentAccountGDP:last.currentAccountGDP,minimumWageCostFactor:last.minimumWageCostFactor});
 }
}
const report={status:'PASS',paths,steps,maxResidual,maxPayrollResidual,minimumFloorSlack,sourceStatuses:evidence.statusCounts,outcomes,scope:'30 presets, three seeds, baseline and two interventions. Hourly floor, payroll, nonretroactive linkage, source-label and accounting checks; not causal employment, inequality or forecast validation.'};
fs.writeFileSync(new URL('../dist/data/wage_validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,outcomes:undefined}));
