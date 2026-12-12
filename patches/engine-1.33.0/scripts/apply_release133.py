"""Apply the reviewed 1.33 changes to the immutable reconstructed 1.32 source."""
from pathlib import Path
import sys,json,re
root=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
def js(s):return s.replace('§',chr(96)).replace('@{',chr(36)+'{')
def rep(s,a,b):
 a,b=js(a),js(b)
 assert a in s,'Source mismatch: '+a[:90]
 return s.replace(a,b)
def edit(name,fn):
 p=root/name;p.write_text(fn(p.read_text()))
before=(root/'dist/app.mjs').read_text()
baseline={'appSections':len(re.findall(r'<section\b',before)),'htmlSections':len(re.findall(r'<section\b',(root/'dist/index.html').read_text())),'essentials':re.findall(r"'([^']+)'",re.search(r'const essentials=\[([\s\S]*?)\];',before).group(1))}
(root/'research/wage_floor').mkdir(exist_ok=True,parents=True)
(root/'research/wage_floor/ui_baseline.json').write_text(json.dumps(baseline,indent=2)+'\n')

def parameters(s):
 s=rep(s,"MODEL_VERSION='1.32.0'","MODEL_VERSION='1.33.0'")
 s=rep(s,"P('wageAdjustment','Wage response to productivity','Demand & production',.8,0,1,.05,'elasticity','Wage level scales with aggregate technology raised to this power.','d'),","P('minimumWageMedian','Minimum wage relative to median pay','Labor market',0,0,100,1,'% median hourly pay','A gross hourly / full-time-equivalent pay floor. 60 means 60% of the represented median wage, not a transfer to nonworkers. The target ratio tracks median pay each year; complete enforcement and a pooled labour market are assumptions. A higher floor can raise payroll funding needs; jobs and GDP respond through existing demand and credit channels. Country notes distinguish national floors, regional proxies and missing data.','d'),\nP('initialMinimumWageMedian','Opening minimum-wage benchmark','Labor market',0,0,100,.01,'% median pay','Source-matched opening floor already reflected in the observed wage bill and income distribution. Used to avoid counting the existing institution as a new payroll cost.','r'),\nP('wageAdjustment','Productivity gains passed to wage growth','Labor market',.8,0,1,.05,'elasticity','0 means no automatic real wage growth from new technology and human-capital gains; 1 means full proportional transmission. The current setting applies to each new annual change, not to gains from earlier years. Producer-price indexation is separate. This is a scenario elasticity, not a measured country correlation or a firm-level wage-premium estimate.','d'),")
 s=rep(s,'export const METRICS={',"export const METRICS={minimumWageMedian:{label:'Minimum wage / median pay · policy target',unit:'% median hourly pay'},realHourlyWageGrowth:{label:'Real hourly wage growth · contract benchmark',unit:'% per year · producer-price adjusted'},")
 s=rep(s,'export function metricValue(row,key) {',"export function metricValue(row,key) {\n if(key==='realHourlyWageGrowth'&&row.realHourlyWageGrowthDefined===0)return null;")
 s=s.replace('Charts show central 95% seed variation. A separate paired-mean 95% interval tests the final GDP treatment effect within this fixed model.','Charts show seed means with pointwise 95% Student t confidence intervals of means. Difference uses matched seed changes. These describe conditional Monte Carlo uncertainty, not real-world policy confidence.')
 return s
edit('dist/parameters.mjs',parameters)

def engine(s):
 s="import {prepareWageRanks,floorWageRanks,wageCostMultiplier,advanceRealWage} from './wages.mjs';\n"+s
 s=rep(s,'this.initialResearchPayroll=p.rdBusiness*p.rdLaborShare/100;','this.initialResearchPayroll=p.rdBusiness*p.rdLaborShare/100;this.baseRealWage=this.wage;this.previousWageProductivity=1;this.previousRealWagePaid=this.wage;')
 s=rep(s,'  // Existing loan stocks are matched against the observed deposits and equity.','  this.wageSchedule=prepareWageRanks(this.households.map(h=>h.earningsWeight),p.initialMinimumWageMedian);\n  this.households.forEach((h,i)=>{h.earningsWeight=this.wageSchedule.ranks[i];h.paidHours=0;});\n  // Existing loan stocks are matched against the observed deposits and equity.')
 s=rep(s,'  this.payroll=this.households.map(()=>0);','  this.payroll=this.households.map(()=>0);this.households.forEach(h=>{h.paidHours=0;});')
 s=rep(s,'  this.wage=Math.max(1e-9,p.laborShare/this.p.employmentRate*Math.pow(Math.max(1e-9,this.lastTechnology/this.p.initialTechnology*humanMultiplier),p.wageAdjustment))*price;','  const wageProductivity=Math.max(1e-9,this.lastTechnology/this.p.initialTechnology*humanMultiplier);\n  this.baseRealWage=advanceRealWage(this.baseRealWage,wageProductivity,this.previousWageProductivity,p.wageAdjustment);\n  this.previousWageProductivity=wageProductivity;\n  const minimumWageCostFactor=wageCostMultiplier(this.wageSchedule,p.minimumWageMedian);\n  this.wage=Math.max(1e-9,this.baseRealWage*minimumWageCostFactor)*price;\n  const realHourlyWageGrowth=100*(this.wage/price/this.previousRealWagePaid-1);this.previousRealWagePaid=this.wage/price;')
 s=rep(s,'   const fundedHours=f.employment*f.hours;f.researchHours','   for(let j=0;j<allocation.length;j++)hs[j].paidHours+=allocation[j]*f.employment*f.hours;\n   const fundedHours=f.employment*f.hours;f.researchHours')
 s=rep(s,'  const netPayroll=sum(this.payroll),earnings=hs.map((h,i)=>this.payroll[i]*h.earningsWeight),earningsTotal=sum(earnings);','  const offered=floorWageRanks(hs.map(h=>h.earningsWeight),p.minimumWageMedian,hs.map(h=>h.employed));\n  const netPayroll=sum(this.payroll),earnings=hs.map((h,i)=>this.payroll[i]*offered.weights[i]),earningsTotal=sum(earnings);')
 s=rep(s,'wages:p.laborShare,','wages:p.laborShare,minimumWageMedian:p.minimumWageMedian,minimumWageCostFactor:1,realHourlyWageGrowth:0,realHourlyWageGrowthDefined:0,')
 s=rep(s,'   wages,gini:gini(hs.map(h=>h.cash)),defaults','   wages,minimumWageMedian:p.minimumWageMedian,minimumWageCostFactor,realHourlyWageGrowth,realHourlyWageGrowthDefined:1,gini:gini(hs.map(h=>h.cash)),defaults')
 return s
edit('dist/engine.mjs',engine)

def configuration(s):
 s=s.replace("'1.30.0','1.30.1','1.31.0'","'1.30.0','1.30.1','1.31.0','1.32.0'")
 pos=s.index('export const earlierSwitches')
 s=s[:pos]+"export function resetExperimentConfiguration(profile){\n const params=sanitize({...DEFAULTS,...profile.params,policyDynamics:1,currencyDynamics:1,tradeEnabled:1,financialMarket:1});\n return {country:profile.code,params,reference:{...params},referenceLabel:profile.name+' · 2023 preset',paths:[],shocks:[],preset:'custom',modelVersion:MODEL_VERSION};\n}\n\n"+s[pos:]
 return rep(s,' const preset=profile.params,prior=profile.macroCalibrationPrior??{},out={...raw};'," const preset=profile.params,prior=profile.macroCalibrationPrior??{},out={...raw};\n if(version!==MODEL_VERSION&&Number.isFinite(raw.exportDemand)&&Math.abs(raw.exportDemand-profile.revision133PriorDefaults?.exportDemand)<1e-8&&!paths.some(p=>p.key==='exportDemand'))out.exportDemand=preset.exportDemand;\n out.initialMinimumWageMedian=preset.initialMinimumWageMedian??0;\n if(raw.minimumWageMedian==null)out.minimumWageMedian=preset.minimumWageMedian??0;")
edit('dist/configuration.mjs',configuration)
edit('dist/event-schedule.mjs',lambda s:rep(rep(s,'openingEventDraft(shocks,horizon,hasParameterPaths=false)','openingEventDraft(shocks,horizon,hasParameterPaths=false,examplesEnabled=true)'),'return events.length||hasParameterPaths?','return events.length||hasParameterPaths||!examplesEnabled?'))
edit('dist/event-editor.mjs',lambda s:rep(rep(s,'getHorizon,onApply})','getHorizon,onApply,automaticExamplesEnabled=()=>true})'),'openingEventDraft(getShocks(),horizon,paths.length>0)','openingEventDraft(getShocks(),horizon,paths.length>0,automaticExamplesEnabled())'))

def app(s):
 s="import {buildChartSeries} from './chart-series.mjs';\nimport {releaseDataURL} from './release-data.mjs';\n"+s
 s=rep(s,'async function init(){try{',"async function init(){try{\n $('#model-version').textContent='Innovation ABM · engine '+MODEL_VERSION;")
 s=rep(s,'resetEconomyParameters,inputStatus','resetEconomyParameters,resetExperimentConfiguration,inputStatus')
 s=rep(s,"'consumptionIncome','investmentShare','wageAdjustment'","'minimumWageMedian','consumptionIncome','investmentShare','wageAdjustment'")
 a=s.index('function chartData(){');b=s.index('function isPolicyQuoteMetric',a);s=s[:a]+'function chartData(){return buildChartSeries(result,metric,scale);}\n'+s[b:]
 s=rep(s,'§First paired seed @{result.first.scenario.seed} · annual policy quote in % · US midpoint if a range · shaded central95% of seeds§','§Mean policy quote across matched seeds · % per year · 95% mean CI · individual US quotes use the midpoint of the range§')
 s=rep(s,"if(metric==='participationRate')return","if(metric==='currentAccountGDP')return 'Current account · positive = surplus, negative = deficit · opening observed, future simulated';\n if(metric==='participationRate')return")
 s=rep(s,'let min=Math.min(...all.map(x=>Math.min(x.low,x.median))),max=Math.max(...all.map(x=>Math.max(x.high,x.median)))','let min=Math.min(...all.map(x=>Math.min(x.low??x.median,x.median))),max=Math.max(...all.map(x=>Math.max(x.high??x.median,x.median)))')
 s=rep(s,"if(d.mode==='level'&&isPolicyQuoteMetric())min=Math.max(0,min);if(d.mode==='level'&&isLaborShare()){min=Math.max(0,min);max=Math.min(100,max);}",'')
 s=rep(s,'const groups=[];for(const r of a){','const groups=[];for(const r of a.filter(r=>Number.isFinite(r.low)&&Number.isFinite(r.high))){')
 s=rep(s,'@{band(scenario)}" fill="url(#band)"/>','@{band(baseline)}" fill="#9195aa" fill-opacity=".12"/><path d="@{band(scenario)}" fill="url(#band)"/>')
 s=rep(s,'<circle cx="@{x(result.params.periods)}" cy="@{y(d.scenario.at(-1).median)}" r="4" fill="#087f62" stroke="white" stroke-width="2"/>','@{Number.isFinite(d.scenario.at(-1).median)?§<circle cx="@{x(result.params.periods)}" cy="@{y(d.scenario.at(-1).median)}" r="4" fill="#087f62" stroke="white" stroke-width="2"/>§:""}')
 s=rep(s,"'Scenario middle 95% · P2.5–P97.5'","'Both seed means · pointwise 95% confidence intervals'")
 a=s.index("  const quoteMode=metric===");b=s.index('  const anchor =',a)
 block="""  const interval=(point,label)=>Number.isFinite(point.low)&&Number.isFinite(point.high)?label+' 95% mean CI '+shown(point.low)+'–'+shown(point.high):label+' CI unavailable · '+(point.n<2?'fewer than two seeds':'zero seed variance');
  tooltip.innerHTML=§<strong>@{calendarLabel(result.first.scenario.rows[current])}</strong>Scenario mean <b>@{shown(scenario.median)}</b><br>Reference mean <b>@{shown(reference.median)}</b><br>@{interval(scenario,'Scenario')}@{d.mode!=='gap'?'<br>'+interval(reference,'Reference'):''}@{missing?'<br>'+explanation:''}@{metric==='currentAccountGDP'&&d.mode==='gap'?'<br>A negative change can still leave a current-account surplus.':''}§;
"""
 s=s[:a]+js(block)+s[b:]
 s=rep(s,"$('#reset').onclick=()=>setProfile(state.country)","$('#reset').onclick=()=>{worker?.terminate();state=resetExperimentConfiguration(profile());persist();location.reload();}")
 s=rep(s,'getHorizon:()=>state.params.periods,onApply:',"getHorizon:()=>state.params.periods,automaticExamplesEnabled:()=>state.preset!=='custom',onApply:")
 s=rep(s,"fetch('./data/'+f)","fetch(releaseDataURL(f))")
 note="""function wageControlNote(d){
 if(d.key==='wageAdjustment')return 'Assumed elasticity, not a measured country correlation. Applies to new annual gains only.';
 if(d.key!=='minimumWageMedian')return '';
 const p=profile();
 if(p.code==='CHN')return '40% is an illustrative assumption: no comparable 2023 national ratio was verified. China has regional floors.';
 if(p.code==='EU27')return 'No single EU-wide statutory minimum. Zero disables an added common floor; national protections still exist.';
 if(['AUT','DNK','FIN','ITA','SWE'].includes(p.code))return 'No national statutory floor. Zero disables an added common floor; collective wage agreements still protect pay.';
 if(p.code==='USA')return '2023 federal benchmark. Higher state/local floors are not captured by this national value.';
 return '2023 gross pay benchmark. Source definitions and coverage are available under ?. Future median indexation is assumed.';
}
function control(d){let info=inputStatus(d,state.params,profile());"""
 s=rep(s,'function control(d){let info=inputStatus(d,state.params,profile());',note)
 s=rep(s,"@{advanced?' · '+esc(info.note):''}","@{advanced?' · '+esc(info.note):wageControlNote(d)?' · '+esc(wageControlNote(d)):''}")
 s=rep(s,"dataVintage:'2023 observations retrieved November 2026'","dataVintage:'2023 opening observations, macro inputs retrieved November 2026; wage benchmarks checked December 2026',chartIntervals:'All chart modes use means and pointwise 95% Student t mean intervals across matched finite seed pairs. Summary low/high fields retained in raw exports are seed percentiles, not mean CIs.'")
 needle='<section class="panel content-panel readable"><h2>Main assumptions</h2>'
 paragraph='<p><strong>Wages.</strong> The minimum is a gross hourly/FTE median-linked ratio applied to paid work. Existing floors are included in opening payroll; a change alters pooled payroll needs and earnings allocation. The opening earnings-rank Gini is preserved when incorporating its existing floor. Complete enforcement, future median indexation and pooled wage costs are assumptions. Zero disables an added uniform floor in countries with collective agreements and in EU27; it does not mean zero wages or no legal protection. China’s 40% is an illustrative assumption. The US figure is federal and omits stronger state/local floors.</p><p><strong>Productivity and pay.</strong> The linkage acts on each new annual change in model technology and human capital, with separate producer-price indexation. It does not reprice past gains. Its 0.8 default is a broad historical reference, not a measured country correlation or causal coefficient. Firm-level wage-premium estimates describe a different relationship. Realised GDP per hour also changes with capital, utilisation and composition.</p>'
 s=rep(s,needle,needle+paragraph)
 s=s.replace('middle 95% of outcomes','95% confidence intervals for seed means').replace('central 95% of outcomes','95% confidence intervals for seed means')
 return s
edit('dist/app.mjs',app)
edit('dist/index.html',lambda s:rep(s,'<span>Innovation ABM · engine 1.31</span>','<span id="model-version">Innovation ABM</span>').replace('id="reset"','id="reset" aria-label="Reset economy and experiment" title="Restore country defaults and clear all experiment assumptions, events and results"').replace('Scenario middle 95% · P2.5–P97.5','Both seed means · pointwise 95% confidence intervals'))
edit('dist/inference-view.mjs',lambda s:rep(s,'Level charts show the middle 95% of simulated seed outcomes (P2.5–P97.5). In <strong>Difference</strong> mode, the line shows the mean paired effect and the shade shows its pointwise 95% Student t confidence interval.','Level and Index show arithmetic seed means and pointwise 95% Student t confidence intervals of those means. Difference uses one change for each matched seed pair and the same mean-CI method. Pairing retains covariance: Var(S − B) = Var(S) + Var(B) − 2 Cov(S,B). A paired difference can exclude zero even when level intervals overlap. A mean percentage effect can differ from a percentage change between means. This is a same-country treatment/reference comparison, not a USA–Italy test. Statistical significance does not validate the model’s country ranking.'))

# Historical studies must use the matching frozen inputs and equations.
p=root/'tests/tfp-frontier.mjs';s=p.read_text()
for name in ['engine','macro-channels','parameters','configuration']:s=s.replace("'../dist/"+name+".mjs'","'../research/frozen_engine_v1_32/"+name+".mjs'")
s=s.replace("'../dist/data/profiles.json'","'../research/frozen_engine_v1_32/profiles.json'");p.write_text(s)
edit('tests/revision131.mjs',lambda s:rep(s,"read('dist/data/profiles.json')","read('research/frozen_engine_v1_31_reporting/profiles.json')"))
edit('research/tfp_country_review/trial.mjs',lambda s:rep(s,"'../../dist/data/profiles.json'","'../../research/frozen_engine_v1_31_reporting/profiles.json'"))
edit('tests/aggregate-productivity.mjs',lambda s:s.replace('essentials:41','essentials:42'))
p=root/'package.json';o=json.loads(p.read_text());o['version']='1.33.0';o.setdefault('devDependencies',{})['jsdom']='26.1.0';p.write_text(json.dumps(o,indent=2)+'\n')
print('Applied 1.33 wage, mean-interval, full-reset and release-cache corrections.')
