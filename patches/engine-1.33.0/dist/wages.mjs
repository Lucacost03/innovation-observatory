// A pooled hourly labour market. Country wage floors are benchmarks, not a
// causal estimate of employment effects. No income is created by redistribution.
const sum=a=>a.reduce((s,x)=>s+x,0);
const mean=a=>sum(a)/a.length;
export function weightedMedian(values,masses=values.map(()=>1)){
 const a=values.map((v,i)=>[v,masses[i]]).filter(([v,w])=>Number.isFinite(v)&&w>0).sort((a,b)=>a[0]-b[0]);
 const total=sum(a.map(x=>x[1]));if(!total)return null;
 let cumulative=0;
 for(let i=0;i<a.length;i++){cumulative+=a[i][1];if(cumulative>=total/2)return cumulative===total/2&&i+1<a.length?(a[i][0]+a[i+1][0])/2:a[i][0];}
 return a.at(-1)[0];
}
export function wageRankGini(values){
 const a=[...values].sort((a,b)=>a-b),total=sum(a);return total>0?sum(a.map((x,i)=>(2*i+1-a.length)*x))/(a.length*total):0;
}
export function floorWageRanks(ranks,ratio,masses){
 const median=weightedMedian(ranks,masses),floor=(median??0)*Math.max(0,Math.min(1,ratio/100));
 return {weights:ranks.map(x=>Math.max(x,floor)),median,floor};
}
const wageRankCache=new Map();
export function prepareWageRanks(raw,openingRatio){
 const key=openingRatio+'|'+raw.join(',');if(wageRankCache.has(key))return wageRankCache.get(key);
 if(!raw.length||raw.some(x=>!Number.isFinite(x)||x<=0))throw Error('Hourly wage ranks must be positive.');
 const target=wageRankGini(raw),logs=raw.map(Math.log),maxLog=Math.max(...logs);
 const ranked=power=>{const a=logs.map(x=>Math.exp(x*power-maxLog*power)),scale=mean(a);return a.map(x=>x/scale);};
 // The opening income proxy already reflects wage institutions. Preserve its
 // earnings-rank Gini instead of counting the existing floor a second time.
 let low=1,high=1;
 while(high<32&&wageRankGini(floorWageRanks(ranked(high),openingRatio).weights)<target-1e-12)high*=2;
 for(let k=0;k<55;k++){const mid=(low+high)/2;if(wageRankGini(floorWageRanks(ranked(mid),openingRatio).weights)<target)low=mid;else high=mid;}
 const ranks=ranked((low+high)/2),openingCost=mean(floorWageRanks(ranks,openingRatio).weights);
 const result=Object.freeze({ranks:Object.freeze(ranks),openingCost,targetGini:target});
 if(wageRankCache.size>=256)wageRankCache.delete(wageRankCache.keys().next().value);wageRankCache.set(key,result);return result;
}
export function wageCostMultiplier(schedule,ratio){
 return mean(floorWageRanks(schedule.ranks,ratio).weights)/schedule.openingCost;
}
export function advanceRealWage(previousWage,productivity,previousProductivity,linkage){
 if(!(previousWage>0&&productivity>0&&previousProductivity>0))throw Error('Wage productivity indexes must be positive.');
 // Apply the current elasticity to this year's change, never to past gains.
 return previousWage*Math.pow(productivity/previousProductivity,linkage);
}
