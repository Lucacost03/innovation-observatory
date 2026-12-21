"""Pre-2019 descriptive stock-rate slope; temporal validation, no macro fitting."""
from pathlib import Path
import csv,gzip,html,json,math,re,statistics

root=Path(__file__).resolve().parents[1];r=root/'research/empirical134';src=r/'sources'
s=gzip.decompress((src/'ecb_policy_history.html.gz').read_bytes()).decode()
t=re.search(r'<tbody>([\s\S]*?)</tbody>',s).group(1)
y=None;changes=[]
for tr in re.findall(r'<tr\b[^>]*>([\s\S]*?)</tr>',t):
 cells=[html.unescape(re.sub('<[^>]+>','',re.sub(r'<sup[\s\S]*?</sup>','',v))).strip() for v in re.findall(r'<td\b[^>]*>([\s\S]*?)</td>',tr)]
 if len(cells)!=6:continue
 if cells[0].isdigit():y=int(cells[0])
 if y and 1999<=y<=2023:changes.append({'year':y,'dateText':cells[1],'depositRate':float(cells[2].replace('−','-'))})
last={}
for x in changes:last.setdefault(x['year'],x['depositRate'])
policy={};prior=None
for y in range(1999,2024):
 if y in last:prior=last[y]
 if prior is not None:policy[y]=prior
rates={}
for x in csv.DictReader(gzip.decompress((src/'corporate_stock_rates.gz').read_bytes()).decode('utf-8-sig').splitlines()):
 if not x['TIME_PERIOD'].endswith('-12'):continue
 if x['OBS_VALUE'] and x.get('OBS_STATUS') not in ['M','L']:
  rates.setdefault(x['REF_AREA'],{})[int(x['TIME_PERIOD'][:4])]=float(x['OBS_VALUE'])
adopt={'AT':1999,'BE':1999,'DE':1999,'ES':1999,'FI':1999,'FR':1999,'GR':2001,'IE':1999,'IT':1999,'LU':1999,'NL':1999,'PT':1999,'SI':2007,'CY':2008,'MT':2008,'SK':2009,'EE':2011,'LV':2014,'LT':2015,'HR':2023}
iso={'AT':'AUT','BE':'BEL','DE':'DEU','ES':'ESP','FI':'FIN','FR':'FRA','GR':'GRC','IE':'IRL','IT':'ITA','LU':'LUX','NL':'NLD','PT':'PRT','SI':'SVN','CY':'CYP','MT':'MLT','SK':'SVK','EE':'EST','LV':'LVA','LT':'LTU','HR':'HRV'}
result=[];patch={}
for area,first in adopt.items():
 rs=rates.get(area,{})
 obs=[{'year':y,'x':policy[y]-policy[y-1],'y':rs[y]-rs[y-1]} for y in range(max(2004,first+1),2019) if y in rs and y-1 in rs and y in policy and y-1 in policy]
 xx=sum(o['x']**2 for o in obs);beta=sum(o['x']*o['y'] for o in obs)/xx if xx else None
 validation=[]
 for y in range(2019,2024):
  if all(z in rs for z in [2018,y]) and y in policy:
   validation.append({'year':y,'observed':rs[y],'baseline':rs[2018]+.5*(policy[y]-policy[2018]),'candidate':rs[2018]+beta*(policy[y]-policy[2018]) if beta is not None else None})
 def rmse(k):return math.sqrt(statistics.mean((o[k]-o['observed'])**2 for o in validation)) if len(validation)==5 and all(o[k] is not None for o in validation) else None
 baseline=rmse('baseline');candidate=rmse('candidate')
 eligible=len(obs)>=10 and beta is not None and 0<=beta<=1 and len(validation)==5 and candidate<.95*baseline
 status='candidate' if eligible else 'rejected or insufficient observations'
 if eligible:patch[iso[area]]={'loanRatePassThrough':beta}
 result.append({'country':iso[area],'area':area,'trainEnd':2018,'nTrainingChanges':len(obs),'beta':beta,'registryBounds':[0,1],'temporalValidationYears':[2019,2023],'baselineRateRMSE':baseline,'candidateRateRMSE':candidate,'status':status,'training':obs,'validation':validation})
report={'method':'OLS through-origin of annual December outstanding-NFC-loan-rate changes on December deposit-facility-rate changes. Training2004–2018, only years after euro adoption. Zero intercept preserves the existing no-policy-change spread assumption. Temporal validation2019–2023 anchored to observed December2018 loan rate. Candidate requires>=10 changes, registry-compatible slope and>=5% lower rate RMSE. No2024/25 macro outcomes fitted. Revised sources, not an as-of-2018 real-time experiment.','causal':False,'policyAnnualEnd':policy,'historicalNegativeRatesRetained':True,'countries':result,'patch':patch,'limitations':['Aggregate stock rates reflect repricing, funding spreads and borrower composition; the slope is not a causal loan-contract or maturity estimate.','Only the current Eurostat/ECB observed euro-area series are eligible; EU27, non-euro EU members, US and China are not assigned copied estimates.','A common policy rate has few independent annual changes; estimation and temporal validation cannot certify structural stability.','Opening loan rates and spread anchors remain unchanged. Candidate slopes still require all-country macro and accounting regression gates.']}
(r/'credit_fit.json').write_text(json.dumps(report,indent=2)+'\n')
(r/'credit_parameter_patch.json').write_text(json.dumps(patch,indent=2)+'\n')
print(json.dumps({'eligible':list(patch),'countries':[{k:v for k,v in x.items() if k not in ['training','validation']} for x in result]},indent=2))
