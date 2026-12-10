// A DOM startup check, not a replacement for a full browser/layout test.
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';import {JSDOM,VirtualConsole} from 'jsdom';
const root=fileURLToPath(new URL('../',import.meta.url)),dist=path.join(root,'dist'),errors=[],virtualConsole=new VirtualConsole();
virtualConsole.on('jsdomError',e=>errors.push(e.stack??e.message));
const dom=new JSDOM(fs.readFileSync(path.join(dist,'index.html'),'utf8'),{url:'https://innovation.test/#simulator',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
const w=dom.window,context=dom.getInternalVMContext();let workers=0,requests=0;
w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
w.HTMLElement.prototype.scrollIntoView=function(){};
w.Worker=class{constructor(){workers++;throw Error('A simulation started automatically.');}};
w.fetch=async input=>{
 requests++;const u=new URL(String(input));assert.equal(u.protocol,'file:');u.search='';
 const name=fileURLToPath(u);assert(name.startsWith(path.join(dist,'data')+path.sep));
 return {ok:true,json:async()=>JSON.parse(fs.readFileSync(name,'utf8'))};
};
const modules=new Map();
for(const name of fs.readdirSync(dist).filter(n=>n.endsWith('.mjs'))){
 const id=pathToFileURL(path.join(dist,name)).href;
 modules.set(id,new vm.SourceTextModule(fs.readFileSync(path.join(dist,name),'utf8'),{context,identifier:id,initializeImportMeta(meta,mod){meta.url=mod.identifier;}}));
}
try{
 const app=modules.get(pathToFileURL(path.join(dist,'app.mjs')).href);
 await app.link((specifier,ref)=>{const id=new URL(specifier,ref.identifier).href;assert(modules.has(id),'Missing browser module '+specifier);return modules.get(id);});
 await app.evaluate();
 for(let n=0;n<100;n++){
  if(w.document.querySelector('#number-minimumWageMedian')&&w.document.querySelector('#load-status').classList.contains('hidden'))break;
  await new Promise(resolve=>setImmediate(resolve));
 }
 const d=w.document;
 assert.equal(d.querySelector('#country').options.length,30,'All presets load');
 assert(d.querySelector('#number-minimumWageMedian'),'Minimum wage in Essentials');
 assert(d.querySelector('#number-wageAdjustment'),'Existing linkage in Essentials');
 assert(d.querySelector('#simple-mode').textContent.includes('42'));
 assert.equal(workers,0,'Manual simulations only');
 assert(d.querySelector('#load-status').classList.contains('hidden'),'Startup completes: '+d.querySelector('#load-status').textContent);
 for(const [code,value]of [['DEU',60.2],['USA',25.96],['CHN',40],['EU27',0],['ITA',0]]){
  d.querySelector('#country').value=code;d.querySelector('#country').dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.equal(Number(d.querySelector('#number-minimumWageMedian').value),value,code+' source benchmark');
  assert.equal(d.querySelector('#number-minimumWageMedian').closest('.parameter-group').querySelector('summary').textContent.startsWith('Labor market'),true);
  assert.equal(Number(d.querySelector('#number-wageAdjustment').value),.8);
 }
 assert.equal(workers,0);assert.equal(errors.length,0,errors.join('\n'));
 console.log(JSON.stringify({status:'PASS',presets:30,requests,workers,essentialControls:42,scope:'Actual module graph, complete data loading, country-specific wage controls, grouped layout and no automatic simulation. Visual browser QA remains separate.'}));
}finally{w.close();}
