// Validation uses one ensemble prediction per country-year. Simulation seeds
// are numerical replications, never extra independent historical observations.
export const HISTORICAL_OPENING_KEYS=['capitalOutputRatio','laborShare','initialHumanCapital','employmentRate','initialParticipationRate','initialPublicDebt','householdWealth','firmLiquidity','initialMortgageGDP','initialHousingGDP','ownerOccupancy','initialIncome','governmentShare','investmentShare','initialPolicyRate','initialInflation','initialExportSales','importShare','otherForeignIncomeGDP','initialIncomeGini','initialWealthGini','initialPopulationMillions'];
export function historicalOpeningReadiness(snapshot,asOf){
 const reasons=[],cutoff=Date.parse(asOf);
 if(!Number.isFinite(cutoff))throw Error('An explicit information cutoff date is required.');
 if(!snapshot||!Number.isInteger(snapshot.year))return {ready:false,reasons:['No complete, dated historical opening snapshot supplied.']};
 if(snapshot.year>new Date(cutoff).getUTCFullYear())reasons.push('Opening year is after the information cutoff.');
 for(const key of HISTORICAL_OPENING_KEYS){
  const o=snapshot.inputs?.[key];
  if(!o||!Number.isFinite(o.value)){reasons.push(key+': missing observation or declared proxy');continue;}
  if(!['observed','derived','proxy'].includes(o.status))reasons.push(key+': unsupported source basis');
  if(!o.url||!Number.isInteger(o.referenceYear)||o.referenceYear>snapshot.year)reasons.push(key+': missing source or future reference year');
  const released=Date.parse(o.publishedAt);
  if(!Number.isFinite(released)||released>cutoff)reasons.push(key+': missing release date or information after cutoff');
  if(o.referenceYear!==snapshot.year&&!o.carryForwardAssumption)reasons.push(key+': unlabelled reference-year mismatch');
 }
 return {ready:reasons.length===0,reasons};
}
export function deteriorationGate(baseline,candidate,{pooledTolerance=.05,countryTolerance=.20,absoluteTolerance=.5}={}){
 if(!baseline?.n||!candidate?.n)return {comparable:false,passed:false,reason:'Missing comparable observations'};
 if(baseline.n!==candidate.n)return {comparable:false,passed:false,reason:'Changed evaluation sample'};
 const increase=candidate.RMSE-baseline.RMSE;
 return {comparable:true,passed:candidate.RMSE<=baseline.RMSE*(1+pooledTolerance)+1e-12,countryMaterial:increase>absoluteTolerance&&candidate.RMSE>baseline.RMSE*(1+countryTolerance),increase};
}
