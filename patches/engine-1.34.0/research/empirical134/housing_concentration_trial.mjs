// Process-local research adapter. Does not edit the application source.
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function reallocateOpeningHousing(e,exponent=1){
  if(!Number.isFinite(exponent)||exponent<0||exponent>3)throw Error('initialHousingConcentration must be in [0,3].');
  const p=e.p,hs=e.households,s=e.society;
  if(!p.housingEnabled)return {ownerIds:[],borrowerIds:[],housing:0,mortgages:0,collateral:0,exponent};
  const owners=[...hs].sort((a,b)=>b.ownership-a.ownership).slice(0,clamp(Math.round(hs.length*p.ownerOccupancy/100),1,hs.length));
  const count=owners.length,mortgageCount=clamp(Math.round(hs.length*p.mortgagedOwnerShare/100),1,count);
  const byEarnings=[...owners].sort((a,b)=>a.earningsWeight-b.earningsWeight),start=Math.floor((count-mortgageCount)/2),borrowers=byEarnings.slice(start,start+mortgageCount);
  // At exponent one, use the same arithmetic and summation order as the
  // existing initializer. Reallocation is also safe after another trial value.
  const weight=h=>exponent===1?h.ownership:h.ownership**exponent;
  const base=s.housing0/hs.length,extra=s.housing0-base*count,totalWeight=sum(owners.map(weight));
  for(const h of hs){h.housing=0;h.mortgage=0;}
  for(const h of owners)h.housing=base+extra*weight(h)/totalWeight;
  const collateral=sum(borrowers.map(h=>h.housing));
  for(const h of borrowers)h.mortgage=p.initialMortgageGDP*h.housing/collateral;
  s.openingMortgageShare=Math.min(p.mortgageLTV/100,p.initialMortgageGDP/Math.max(1e-9,collateral));
  return {ownerIds:owners.map(h=>h.id),borrowerIds:borrowers.map(h=>h.id),housing:sum(hs.map(h=>h.housing)),mortgages:sum(hs.map(h=>h.mortgage)),collateral:sum(borrowers.map(h=>h.housing)),openingMortgageShare:s.openingMortgageShare,exponent};
}

export function installHousingConcentrationTrial(Society,selectExponent=()=>1){
  const original=Society.prototype.initialize;
  Society.prototype.initialize=function(e){original.call(this,e);reallocateOpeningHousing(e,selectExponent(e));};
  return ()=>{Society.prototype.initialize=original;};
}
