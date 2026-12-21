import assert from 'node:assert/strict';
import fs from 'node:fs';
import {averageAnnualRealGDPGrowth,averageGDPGrowthComparison} from '../dist/average-gdp-growth.mjs';
import {runEnsemble} from '../dist/engine.mjs';
const close=(a,b)=>assert(Math.abs(a-b)<1e-10,`${a} differs from ${b}`);
const path=values=>values.map((output,t)=>({t,output,realGDPPerCapitaGrowth:999,population:100+t*50}));
close(averageAnnualRealGDPGrowth(path([100,110,99])),0); // +10%, -10%; not the negative CAGR.
close(averageAnnualRealGDPGrowth(path([100,120,132])),15); // All years, not the final +10%.
close(averageAnnualRealGDPGrowth(path([200,240,264])),15); // Opening size is not a growth contribution.
close(averageAnnualRealGDPGrowth(path([100,90,81])),-10);
assert.equal(averageAnnualRealGDPGrowth(path([100])),null);
assert.equal(averageAnnualRealGDPGrowth(path([100,null,110])),null);
assert.equal(averageAnnualRealGDPGrowth(path([100,0,110])),null);
assert.equal(averageAnnualRealGDPGrowth([{t:0,output:100},{t:2,output:110}]),null);
const make=(baseline,scenario)=>({baseline:baseline.map((v,seed)=>({seed,rows:path(v)})),scenario:scenario.map((v,seed)=>({seed,rows:path(v)}))});
const raw=make([[100,100,100],[100,100,100],[100,100,100]],[[100,120,132],[100,90,90],[100,100,200]]),a=averageGDPGrowthComparison(raw);
close(a.difference,20);assert.equal(a.periods,2);assert.equal(a.seedPairs,3);close(a.scenario-a.reference,a.difference);
close(averageGDPGrowthComparison(make([[100,110,121]],[[100,110,121]])).difference,0);
assert.equal(averageGDPGrowthComparison(make([[100,100]],[[100,null]])).defined,false);
assert.throws(()=>averageGDPGrowthComparison({...raw,scenario:raw.scenario.slice(1)}),/matched/);
const mismatched=structuredClone(raw);mismatched.scenario[0].seed=42;assert.throws(()=>averageGDPGrowthComparison(mismatched),/seed IDs/);
const profiles=JSON.parse(fs.readFileSync(new URL('../dist/data/profiles.json',import.meta.url))),p=profiles.find(p=>p.code==='ITA').params;
const result=runEnsemble({params:{...p,periods:8,replications:2},reference:p,paths:[{key:'governmentShare',start:1,end:3,target:p.governmentShare*.9,mode:'pulse'}]});
const summary=averageGDPGrowthComparison(result.raw);
const independently=(side)=>result.raw[side].reduce((total,run)=>total+run.rows.slice(1).reduce((sum,r,t)=>sum+100*(r.output/run.rows[t].output-1),0)/8,0)/2;
close(summary.difference,independently('scenario')-independently('baseline'));
assert(summary.defined&&summary.periods===8&&summary.seedPairs===2);
console.log('PASS: all-year arithmetic GDP growth, paired seed means, total GDP, opening-year exclusion, invalid/mismatched paths and an actual eight-year experiment.');
