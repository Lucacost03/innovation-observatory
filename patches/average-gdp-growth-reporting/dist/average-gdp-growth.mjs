// Report-only calculation. Year 0 supplies the denominator for year 1;
// it is not an extra simulated growth observation. Each year has equal weight.
export function averageAnnualRealGDPGrowth(rows){
 if(!Array.isArray(rows)||rows.length<2)return null;
 let mean=0;
 for(let t=1;t<rows.length;t++){
  const prior=rows[t-1],current=rows[t];
  if(!prior||!current||!Number.isFinite(prior.output)||prior.output<=0||!Number.isFinite(current.output)||current.output<0)return null;
  if((prior.t!=null||current.t!=null)&&current.t!==prior.t+1)return null;
  const growth=100*(current.output/prior.output-1);
  if(!Number.isFinite(growth))return null;
  mean+=(growth-mean)/t;
 }
 return mean;
}

export function averageGDPGrowthComparison(raw){
 const baseline=raw?.baseline??[],scenario=raw?.scenario??[];
 if(baseline.length!==scenario.length)throw Error('Average GDP growth requires matched seed pairs.');
 const periods=Math.max(0,(baseline[0]?.rows?.length??1)-1),pairs=[];
 for(let i=0;i<baseline.length;i++){
  const b=baseline[i],s=scenario[i];
  if(b.seed!==s.seed)throw Error('Average GDP growth seed IDs do not match.');
  if(b.rows.length!==periods+1||s.rows.length!==periods+1)throw Error('Average GDP growth requires the same full time horizon.');
  for(let t=0;t<=periods;t++)if(b.rows[t]?.t!==s.rows[t]?.t)throw Error('Average GDP growth periods do not match.');
  const reference=averageAnnualRealGDPGrowth(b.rows),scenarioMean=averageAnnualRealGDPGrowth(s.rows);
  pairs.push({seed:b.seed,reference,scenario:scenarioMean,difference:reference!=null&&scenarioMean!=null?scenarioMean-reference:null});
 }
 const defined=periods>0&&pairs.length>0&&pairs.every(p=>Number.isFinite(p.difference));
 const mean=key=>defined?pairs.reduce((sum,p)=>sum+p[key]/pairs.length,0):null;
 return {reference:mean('reference'),scenario:mean('scenario'),difference:mean('difference'),periods,seedPairs:pairs.length,defined,pairs,unit:'percentage points',method:'Arithmetic mean of annual total real GDP percentage changes over all simulated transitions, scenario minus reference; arithmetic mean across matched seed pairs. Not per-capita growth, final-year growth or compounded annual growth.'};
}
