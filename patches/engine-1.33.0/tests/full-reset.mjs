import assert from 'node:assert/strict';import fs from 'node:fs';
import {resetExperimentConfiguration,restoreConfiguration,MODEL_VERSION} from '../dist/configuration.mjs';
import {DEFAULTS,sanitize} from '../dist/parameters.mjs';import {openingEventDraft} from '../dist/event-schedule.mjs';
const profiles=JSON.parse(fs.readFileSync(new URL('../dist/data/profiles.json',import.meta.url)));
for(const p of profiles){
 const reset=resetExperimentConfiguration(p),expected=sanitize({...DEFAULTS,...p.params,policyDynamics:1,currencyDynamics:1,tradeEnabled:1,financialMarket:1});
 assert.deepEqual(reset.params,expected);assert.deepEqual(reset.reference,expected);assert.notEqual(reset.params,reset.reference);
 assert.equal(reset.preset,'custom');assert.deepEqual(reset.paths,[]);assert.deepEqual(reset.shocks,[]);assert.equal(reset.modelVersion,MODEL_VERSION);
 assert.equal(reset.params.periods,DEFAULTS.periods);assert.equal(reset.params.replications,DEFAULTS.replications);
 assert.deepEqual(restoreConfiguration(JSON.parse(JSON.stringify(reset)),profiles).state,reset);
 assert.deepEqual(openingEventDraft([],40,false,false),{events:[],exampleLoaded:false});
 const saved={...reset,modelVersion:'1.32.0',params:{...reset.params,exportDemand:p.revision133PriorDefaults.exportDemand,wageAdjustment:.35},reference:{...reset.params},paths:[{key:'wageAdjustment',start:5,end:5,target:.9,mode:'step'}],shocks:[{type:'demand',start:5,duration:1,magnitude:-10,recovery:0}]};
 const restored=restoreConfiguration(saved,profiles);assert(!restored.rebuildPreset);assert.equal(restored.state.params.wageAdjustment,.35);assert.deepEqual(restored.state.paths,saved.paths);assert.deepEqual(restored.state.shocks,saved.shocks);assert.equal(restored.state.params.exportDemand,p.params.exportDemand);
 saved.params.exportDemand=1.234567;assert.equal(restoreConfiguration(saved,profiles).state.params.exportDemand,1.234567);
}
assert(openingEventDraft([],40).events[0].effects.length);
console.log('PASS: all30 full reset, design/reference/events, empty custom planner and preserved 1.32 authored studies.');
