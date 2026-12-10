import fs from 'node:fs';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {Economy,simulate} from '../dist/engine.mjs';import {PARAMETERS} from '../dist/parameters.mjs';
const root=new URL('../',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,root))),profiles=read('dist/data/profiles.json'),old=read('research/frozen_engine_v1_32/profiles.json');
let maxExportError=0,maxResidual=0;
for(const p of profiles){
 const prior=old.find(x=>x.code===p.code);
 for(const [key,v]of Object.entries(prior.params))if(key!=='exportDemand')assert.equal(p.params[key],v,'Original input: '+key);
 const frozen={...p.params,populationDynamics:0,priceDynamics:0,policyDynamics:0,currencyDynamics:0,foreignPriceGrowth:0,foreignDemandGrowth:0,supplyVolatility:0};
 const fitted=[2026,9945,17864].reduce((s,seed)=>s+new Economy(frozen,seed).step(1,1).exports,0)/3;
 maxExportError=Math.max(maxExportError,Math.abs(fitted-p.params.initialExportSales));assert(Math.abs(fitted-p.params.initialExportSales)<.001);
}
const china=profiles.find(x=>x.code==='CHN');
for(let i=0;i<10;i++){
 const run=simulate({...china.params,periods:20},2026+i*7919);assert(run.rows[0].currentAccountGDP>0);assert(run.rows[1].currentAccountGDP>0&&run.rows[2].currentAccountGDP>0);
 for(const r of run.rows)maxResidual=Math.max(maxResidual,r.relativeResidual,r.financeResidual);
}
const adverse=simulate({...china.params,periods:8},2026,{shocks:[{type:'foreignDemand',start:1,duration:4,magnitude:-80,recovery:0}]});
assert(adverse.rows.slice(1).some(r=>r.currentAccountGDP<0),'No current-account sign restriction');
const digest=path=>createHash('sha256').update(fs.readFileSync(new URL(path,root))).digest('hex');
for(const name of ['trade.mjs','monetary.mjs','aggregate-productivity.mjs'])assert.equal(digest('dist/'+name),digest('research/frozen_engine_v1_32/'+name));
// The economic source is byte-identical to the locally tested 270-path engine.
assert.equal(digest('dist/engine.mjs'),'2652dcec27b57e6b7ca3221174674327838f168ce14441111563aa6151d21bb6');
assert.equal(digest('dist/wages.mjs'),'5f50c5c1fd2c9e0052a67ab7cf9c6fd8180bbba09b479000619a08d22dbd0c22');
const source=fs.readFileSync(new URL('dist/app.mjs',root),'utf8'),html=fs.readFileSync(new URL('dist/index.html',root),'utf8'),baseline=read('research/wage_floor/ui_baseline.json');
const essential=source.match(/const essentials=\[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(s=>s.slice(1,-1));
assert.equal(essential.length,42);assert.equal(new Set(essential).size,42);assert.deepEqual(new Set(essential),new Set([...baseline.essentials,'minimumWageMedian']));
assert.equal((source.match(/<section\b/g)??[]).length,baseline.appSections);assert.equal((html.match(/<section\b/g)??[]).length,baseline.htmlSections);
for(const key of ['minimumWageMedian','wageAdjustment'])assert.equal(PARAMETERS.find(p=>p.key===key).group,'Labor market');
assert(source.includes("fetch(releaseDataURL(f))"));
console.log(JSON.stringify({status:'PASS',countries:30,frozenOpeningChecks:90,chinaSeeds:10,maxExportError,maxResidual,essentials:42,newSections:0,scope:'Unchanged original observations and trade/monetary/TFP equations; local-tested engine hashes; default surplus and adverse deficit both possible.'}));
