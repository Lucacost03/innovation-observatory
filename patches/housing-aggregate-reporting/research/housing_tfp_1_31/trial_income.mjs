import fs from 'node:fs';
import {simulate} from '../../dist/engine.mjs';
import {Society} from '../../dist/society.mjs';
const profiles=JSON.parse(fs.readFileSync(new URL('../../dist/data/profiles.json',import.meta.url))),seeds=[2026,9945,17864];
const original=Society.prototype.closeHousing;
const sum=a=>a.reduce((s,x)=>s+x,0),clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
function candidate(e,p,flows,quote,price){
 const oldPrice=this.housingPrice;
 original.call(this,e,p,flows,quote,price);
 if(!p.housingEnabled)return;
 const laggedIncome=sum(e.households.map(h=>h.lastIncome??h.income));
 const realIncomePerPerson=laggedIncome/Math.max(1e-12,this.priorHousingCPI??100)*100/Math.max(1e-12,this.priorHousingPopulation??100)*100;
 const incomeIndex=Math.max(1e-9,realIncomePerPerson/this.p.initialIncome);
 const scarcity=this.population/100/(this.housingUnits/this.housing0),rateMove=quote-(this.p.initialPolicyRate+this.p.mortgageSpread);
 const target=price*scarcity*incomeIndex*Math.exp(-p.housingRateSensitivity*rateMove);
 const next=oldPrice*Math.exp(clamp(p.housePriceAdjustment*Math.log(Math.max(1e-9,target)/oldPrice),Math.log(.85),Math.log(1.15)));
 const difference=next-this.housingPrice;
 this.housingPrice=next;flows.housePriceValuation+=this.housingUnits*difference;
 flows.bankHousingValuation+=e.bank.housing*difference;e.bank.equity+=e.bank.housing*difference;
 this.priorHousingCPI=e.prices.consumerPriceIndex;this.priorHousingPopulation=this.population;
}
const rows=[];let maxResidual=0;
try{
 for(const profile of profiles)for(const seed of seeds){
  const pair={country:profile.code,seed};
  for(const [mode,fn]of [['baseline',original],['incomeTrial',candidate]]){
   Society.prototype.closeHousing=fn;
   const run=simulate({...profile.params,periods:40},seed,{snapshots:false});
   pair[mode]={};
   for(const t of [1,2,10,40])pair[mode][t]={gdp:run.rows[t].output,hpi:run.rows[t].housePriceIndex};
   pair[mode].minimumGDP=Math.min(...run.rows.map(r=>r.output));pair[mode].maximumPublicDebtGDP=Math.max(...run.rows.map(r=>r.publicDebtGDP));
   for(const row of run.rows)maxResidual=Math.max(maxResidual,row.relativeResidual??0,row.financeResidual??0);
  }
  rows.push(pair);
 }
}finally{Society.prototype.closeHousing=original;}
fs.writeFileSync(new URL('income_trial_paths.json',import.meta.url),JSON.stringify({createdAt:new Date().toISOString(),seeds,paths:rows.length*2,maxResidual,rows,scope:'One predeclared unit-elastic lagged real household-income-per-person addition to the existing price target. No parameter tuning. Retrospective HPI checks are diagnostic, not independent validation.'},null,2)+'\n');
console.log(JSON.stringify({status:'PASS',paths:rows.length*2,maxResidual}));
