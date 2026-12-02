import assert from 'node:assert/strict';
import {METRICS} from '../dist/parameters.mjs';
import {findMetricEntries,exactMetricKey} from '../dist/metric-search.mjs';
for(const [key,d]of Object.entries(METRICS).filter(([,d])=>!d.hidden)){
 assert.equal(exactMetricKey(METRICS,d.label),key,'Exact graph label selects its series');
 assert.equal(exactMetricKey(METRICS,d.label.toUpperCase()),key,'Case-insensitive exact label');
 assert(findMetricEntries(METRICS,d.label).some(([k])=>k===key));
}
for(const [query,key]of [['real GDP','output'],['TFP','aggregateTFPLevel'],['TFP growth','aggregateTFPGrowth'],['house prices','housePriceIndex']])assert.equal(exactMetricKey(METRICS,query),key);
assert.equal(exactMetricKey(METRICS,'not a real variable'),null);
assert(findMetricEntries(METRICS,'whole economy TFP').length>=2);
assert.equal(findMetricEntries(METRICS,'not a real variable').length,0);
const domesticOnly=new Set(['output','aggregateTFPLevel']);
assert.equal(exactMetricKey(METRICS,'US donor TFP proxy index',domesticOnly),null);
assert(findMetricEntries(METRICS,'TFP',domesticOnly).every(([key])=>domesticOnly.has(key)));
for(const [key]of findMetricEntries(METRICS))assert(!METRICS[key].hidden,'Legacy firm proxies stay hidden');
console.log('PASS: every exact visible label, case-insensitive lookup, aliases, partial matches, missing names and country availability.');
