// Whole-model growth accounting. A reporting residual, not an innovation rule.
// Real GDP includes housing services and construction. Capital includes opening
// active and dormant productive capital plus dwelling structures. Paid hours
// include production and research; unpaid household work and land are absent.
export function aggregateProductivity(output,capital,hours,base,previous=null){
 const valid=[output,capital,hours,base.output,base.capital,base.hours].every(x=>Number.isFinite(x)&&x>0);
 const alpha=base.capitalShare;
 if(!Number.isFinite(alpha)||alpha<0||alpha>1)throw Error('Invalid growth-accounting capital share.');
 const value=valid?100*(output/base.output)/((capital/base.capital)**alpha*(hours/base.hours)**(1-alpha)):0;
 const defined=valid&&Number.isFinite(value)&&value>0;
 const priorValid=previous?.defined&&[previous.output,previous.capital,previous.hours,previous.level].every(x=>Number.isFinite(x)&&x>0);
 const growthDefined=!!(defined&&priorValid);
 return {
  aggregateTFPLevel:defined?value:0,aggregateTFPDefined:Number(defined),
  aggregateTFPGrowth:growthDefined?100*(value/previous.level-1):0,aggregateTFPGrowthDefined:Number(growthDefined),
  aggregateCapitalInput:capital,aggregateHoursInput:hours,
  aggregateGDPLogGrowth:growthDefined?100*Math.log(output/previous.output):0,
  aggregateTFPLogContribution:growthDefined?100*Math.log(value/previous.level):0,
  aggregateCapitalLogContribution:growthDefined?100*alpha*Math.log(capital/previous.capital):0,
  aggregateHoursLogContribution:growthDefined?100*(1-alpha)*Math.log(hours/previous.hours):0,
 };
}
