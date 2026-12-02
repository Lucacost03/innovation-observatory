"""Rebuild the all-preset TFP plausibility screen from retained primary inputs."""
from pathlib import Path
import hashlib,json,math
import pandas as pd
R=Path(__file__).resolve().parents[1];D=R/'dist';out=R/'research/tfp_country_review'
source=R/'research/source_snapshots/pwt110.xlsx'
df=pd.read_excel(source,sheet_name='Data',usecols=['countrycode','year','rtfpna','cgdpo'])
lookup={(r.countrycode,int(r.year)):r for r in df.itertuples(index=False)}
profiles=json.loads((D/'data/profiles.json').read_text());weights=json.loads((D/'data/macro_external_benchmarks.json').read_text())['EUweights']
trial=json.loads((out/'trial.json').read_text());models={x['country']:x for x in trial['countries']}
def national(code,a,b):return 100*((lookup[code,b].rtfpna/lookup[code,a].rtfpna)**(1/(b-a))-1)
def growth(code,a,b):return sum(weights[c]*national(c,a,b) for c in weights) if code=='EU27' else national(code,a,b)
rows=[]
for p in profiles:
 c=p['code'];g=growth(c,2013,2023)
 assert math.isclose(g,p['params']['observedTFPGrowth'],rel_tol=1e-8,abs_tol=1e-8),(c,g,p['params']['observedTFPGrowth'])
 rows.append(dict(country=c,name=p['name'],historical2000_2023=growth(c,2000,2023),historical2013_2023=g,previous=models[c]['before'],corrected=models[c]['candidate'],sourceCoverage='Fixed 2023 PPP-output-weighted mean of 27 national growth rates, not official consolidated EU TFP' if c=='EU27' else 'PWT national-price TFP; common country coverage and years'))
pooled=[r for r in rows if r['country']!='EU27']
comparison={}
for horizon in ['10','40']:
 comparison[horizon]={}
 for mode in ['previous','corrected']:
  errors=[r[mode][horizon]-r['historical2013_2023'] for r in pooled]
  comparison[horizon][mode]={'RMSE':(sum(e*e for e in errors)/len(errors))**.5,'MAE':sum(abs(e) for e in errors)/len(errors)}
report=dict(status='PASS',engineVersion='1.32.0',source={'name':'Penn World Table 11.0','variable':'rtfpna','url':'https://www.rug.nl/ggdc/productivity/pwt/','file':'research/source_snapshots/pwt110.xlsx','sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'lastObservation':2023},countryPresets=30,historicalComparisonsVerified=30,simulatedPaths=trial['paths'],seeds=trial['seeds'],periods=40,maxAccountingResidual=trial['maxResidual'],countryRows=rows,historicalGapScreens=comparison,maximumTwoYearGDPChange=max(abs(r['before']['2']['gdp']-r['candidate']['2']['gdp']) for r in trial['rows']),scope='Historical gaps are descriptive plausibility screens comparing a future simulation with the past; they are not forecast errors. OECD convergence is a conditional scenario, not an observed recovery. No coefficient or country ranking was fitted. The model still differs materially from national productivity data. Countries and the overlapping EU27 aggregate are reported separately.')
(D/'data/tfp_country_review.json').write_text(json.dumps(report,indent=2)+'\n')
(D/'tfp-audit-data.mjs').write_text('export const TFP_AUDIT='+json.dumps(report,separators=(',',':'))+';\n')
(out/'audit.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k not in ['source','countryRows']},indent=2))
