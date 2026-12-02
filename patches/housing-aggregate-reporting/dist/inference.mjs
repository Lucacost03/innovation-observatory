// Paired seed-level Monte Carlo inference, conditional on a fixed model.
// Student t interval: NIST/SEMATECH, handbook/prc/section3/prc312.htm.
const lanczos=[676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];
function logGamma(z){if(z<.5)return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);z--;let x=.99999999999980993;for(let i=0;i<lanczos.length;i++)x+=lanczos[i]/(z+i+1);const t=z+lanczos.length-.5;return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);}
function betaFraction(a,b,x){const tiny=1e-300;let c=1,d=1-(a+b)*x/(a+1);if(Math.abs(d)<tiny)d=tiny;d=1/d;let h=d;for(let m=1;m<=300;m++){let aa=m*(b-m)*x/((a+2*m-1)*(a+2*m));d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;h*=d*c;aa=-(a+m)*(a+b+m)*x/((a+2*m)*(a+2*m+1));d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;const change=d*c;h*=change;if(Math.abs(change-1)<3e-14)return h;}throw Error('Student t probability did not converge.');}
function regularizedBeta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const front=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));return x<(a+1)/(a+b+2)?front*betaFraction(a,b,x)/a:1-front*betaFraction(b,a,1-x)/b;}
export function studentTwoSidedP(t,df){if(!(df>0)||!Number.isFinite(t))return null;return Math.max(0,Math.min(1,regularizedBeta(df/(df+t*t),df/2,.5)));}
const criticalCache=new Map();
export function studentCritical95(df){if(!(df>0))return null;if(criticalCache.has(df))return criticalCache.get(df);let low=0,high=2;while(studentTwoSidedP(high,df)>.05)high*=2;for(let i=0;i<65;i++){const middle=(low+high)/2;if(studentTwoSidedP(middle,df)>.05)low=middle;else high=middle;}const value=(low+high)/2;criticalCache.set(df,value);return value;}
export function pairedMeanInference(values){
 const a=values.filter(Number.isFinite),n=a.length;let mean=0,m2=0;for(let i=0;i<n;i++){const delta=a[i]-mean;mean+=delta/(i+1);m2+=delta*(a[i]-mean);}
 const result={n,mean:n?mean:null,confidence:.95,df:Math.max(0,n-1),standardError:null,low:null,high:null,t:null,pValue:null,significant:false,status:'insufficientSeeds'};
 if(n<2)return result;
 const se=Math.sqrt(Math.max(0,m2)/(n-1)/n);result.standardError=se;
 // No artificial epsilon variance or invented p-value for a degenerate sample.
 if(se===0)return {...result,low:mean,high:mean,status:mean===0?'identicalPairs':'zeroVariance'};
 const t=mean/se,margin=studentCritical95(n-1)*se,pValue=studentTwoSidedP(t,n-1);
 return {...result,low:mean-margin,high:mean+margin,t,pValue,significant:pValue<.05,status:'estimated'};
}
export function inferFinalEffects(paired){return {method:'Paired Student t, two-sided 95% CI; independent seed pairs, one final-period effect per seed. Approximate for non-normal seed effects. Fixed-model Monte Carlo uncertainty only; no empirical causal confidence or data/parameter uncertainty.',primaryOutcome:'output',primaryHorizon:'final model year',effects:Object.fromEntries(['output','aggregateTFPLevel','technology','realGDPPerCapitaGrowth','employmentPopulation','loans'].map(k=>[k,pairedMeanInference(paired.map(p=>p[k]))]))};}
