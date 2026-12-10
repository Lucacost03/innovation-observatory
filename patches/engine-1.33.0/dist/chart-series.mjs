import {METRICS,metricValue} from './parameters.mjs';
import {pairedMeanInference} from './inference.mjs';
export function buildChartSeries(result,metric,scale='level'){
 const meta=METRICS[metric];if(!meta)throw Error('Unknown chart measure.');
 const factor=meta.displayMultiplier??1,mode=scale==='index'&&!meta.index?'level':scale;
 const groups={baseline:[],scenario:[]},baseline=result.raw.baseline,scenario=result.raw.scenario;
 if(baseline.length!==scenario.length)throw Error('Chart series require matched seed pairs.');
 for(let i=0;i<baseline.length;i++)if(baseline[i].seed!==scenario[i].seed)throw Error('Chart seed IDs do not match.');
 const point=(values,t)=>{const a=pairedMeanInference(values);return {t,median:a.mean,low:a.low,high:a.high,n:a.n,inferenceStatus:a.status};};
 for(let t=0;t<=result.params.periods;t++){
  const bs=[],ss=[];
  for(let i=0;i<baseline.length;i++){
   if(!baseline[i].rows[t]||!scenario[i].rows[t])continue;
   const bv=metricValue(baseline[i].rows[t],metric),sv=metricValue(scenario[i].rows[t],metric);
   if(!Number.isFinite(bv)||!Number.isFinite(sv))continue;
   let b=factor*bv,s=factor*sv;
   if(mode==='index'){
    if(!baseline[i].rows[0])continue;
    const value=metricValue(baseline[i].rows[0],metric);
    if(!Number.isFinite(value)||Math.abs(value)<=1e-9)continue;
    const opening=factor*value;b=100*b/opening;s=100*s/opening;
   }
   if(mode==='gap'){
    if(meta.index&&Math.abs(b)<=1e-9)continue;
    s=meta.index?100*(s/b-1):s-b;b=0;
   }
   bs.push(b);ss.push(s);
  }
  groups.baseline.push(point(bs,t));groups.scenario.push(point(ss,t));
 }
 return {...groups,mode,meta,confidence:.95,estimand:'mean',interval:'pointwise Student t mean confidence interval'};
}
