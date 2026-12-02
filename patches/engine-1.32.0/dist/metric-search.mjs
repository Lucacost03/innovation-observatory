import {sortedMetricEntries} from './metric-menu.mjs';
const normalise=text=>String(text).normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
const aliases={output:['GDP','real GDP'],nominalOutput:['nominal GDP'],aggregateTFPLevel:['TFP','total factor productivity','whole economy TFP'],aggregateTFPGrowth:['TFP growth','total factor productivity growth'],housePriceIndex:['house prices','housing price index'],netWealthGini:['net wealth inequality']};
export function findMetricEntries(metrics,query='',available=null){
 const words=normalise(query).split(' ').filter(Boolean);
 return sortedMetricEntries(metrics).filter(([key,d])=>(!available||available.has(key))&&words.every(word=>normalise([d.label,key,...(aliases[key]??[])].join(' ')).includes(word)));
}
export function exactMetricKey(metrics,query,available=null){
 const text=normalise(query);if(!text)return null;
 const entries=sortedMetricEntries(metrics).filter(([key])=>!available||available.has(key));
 return entries.find(([key,d])=>normalise(d.label)===text)?.[0]
  ??entries.find(([key])=>normalise(key)===text||(aliases[key]??[]).some(a=>normalise(a)===text))?.[0]??null;
}
export function mountMetricSearch({input,list,status,select,metrics,onSelect}){
 const available=()=>new Set([...select.options].filter(o=>!o.disabled).map(o=>o.value));
 const choose=key=>{input.removeAttribute('list');select.value=key;onSelect(key);status.textContent='Selected: '+metrics[key].label+'.';};
 function refresh(){
  input.setAttribute('list',list.id);
  const matches=findMetricEntries(metrics,input.value,available());
  list.replaceChildren(...matches.map(([,d])=>{const option=document.createElement('option');option.value=d.label;return option;}));
  status.textContent=input.value.trim()?(matches.length?matches.length+' matching variables. Select a suggestion or enter an exact name.':'No matching variable. Try part of its name.'):'Type a variable name, or use the alphabetical selector.';
  return matches;
 }
 input.addEventListener('input',()=>{refresh();const key=exactMetricKey(metrics,input.value,available());if(key)choose(key);});
 input.addEventListener('change',()=>{const key=exactMetricKey(metrics,input.value,available());if(key)choose(key);});
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'){input.value='';refresh();return;}
  if(e.key!=='Enter')return;
  e.preventDefault();
  const matches=refresh(),key=exactMetricKey(metrics,input.value,available())??(matches.length===1?matches[0][0]:null);
  if(key)choose(key);
 });
 select.addEventListener('change',()=>{input.value='';refresh();});
 refresh();return {refresh};
}
