"""Pin published 2023 wage ratios; never represent missing estimates as observations."""
from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
profiles=json.loads((root/'dist/data/profiles.json').read_text())
ec='https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX%3A52026SC0237'
oecd='https://data-explorer.oecd.org/vis?df[ag]=OECD.ELS.SAE&df[id]=DSD_EARNINGS@MIN2AVE&df[vs]=1.0&dq=.....MEDIAN.&pd=2023,2023'
eurostat='https://webgate.ec.europa.eu/eurostat/cache/metadata/en/earn_minw_esms.htm'
prior='https://ec.europa.eu/economy_finance/publications/pages/publication746_en.pdf'
# Commission SWD(2026)237 Table A.3: 2023 basic gross FTE pay, SES2022 + LCI.
observed={'BGR':52.0,'CZE':50.6,'DEU':60.2,'IRL':53.6,'GRC':60.0,'ESP':56.5,'FRA':67.1,'HRV':55.3,'CYP':55.7,'LVA':47.8,'LTU':51.4,'LUX':59.4,'HUN':56.3,'MLT':47.3,'NLD':59.6,'POL':62.2,'PRT':67.9,'ROU':59.3,'SVN':67.1,'SVK':54.1}
# OECD MIN2AVE / MEDIAN, full-time employees, 2023.
oecd_values={'BEL':46.88,'EST':40.13,'USA':25.96}
rows=[]
for p in profiles:
 code=p['code']
 p.setdefault('revision133PriorDefaults',{'exportDemand':p['params']['exportDemand']})
 if code in observed:
  value=observed[code];status='observed';source='European Commission SWD(2026)237, Table A.3';url=ec
  note='2023 statutory minimum / median basic gross FTE earnings. SES2022 earnings advanced using LCI; excludes overtime, bonuses and 13th/14th pay. Covers enterprises with at least 10 employees, NACE B–S excluding O. This published statistical ratio is mapped to a simplified hourly floor, not a 2026 wage or a causal estimate.'
 elif code in oecd_values:
  value=oecd_values[code];status='observed';source='OECD Earnings database, MIN2AVE, MEDIAN, 2023';url=oecd
  note='2023 statutory minimum / median earnings of full-time employees. OECD definitions differ from the Commission basic-FTE series used for 20 EU presets; cross-country comparisons require care.'
  if code=='USA':note+=' This is the federal benchmark; stronger state/local floors are not captured and can make it understate the effective floor.'
 elif code=='CHN':
  value=40;status='assumed';source='Explicit missing-data assumption; regional wage-floor system';url='https://ilostat.ilo.org/topics/wages/'
  note='No comparable 2023 national minimum/median employee-pay ratio was verified. China has regional floors. 40% is illustrative and adjustable, NOT an empirical Chinese observation, national law or a ratio to average wages/household income. Geographic variation, coverage and compliance are unestimated. Check alternatives.'
 else:
  value=0;status='design';source='Eurostat minimum-wage institutional metadata';url=eurostat
  note=('No single EU-wide statutory minimum exists. Zero disables an added uniform EU-wide floor; national minima and collective agreements still exist. A positive common-floor setting is hypothetical.' if code=='EU27' else 'No national statutory minimum: sectoral collective agreements protect pay. Zero disables an added uniform national floor; it does NOT mean zero wages or no negotiated protection. A positive setting is a hypothetical national floor.')
  note+=' The opening wage bill and earnings dispersion already reflect existing institutions.'
 p['params'].update(minimumWageMedian=value,initialMinimumWageMedian=value)
 provenance={'status':status,'source':source,'url':url,'year':2023 if status=='observed' else None,'parameterValue':value,'unit':'% median gross hourly / FTE pay','note':note+' Complete enforcement and future median-linked indexation are model assumptions.'}
 p['provenance']['minimumWageMedian']=provenance
 p['provenance']['initialMinimumWageMedian']={**provenance,'note':'Opening reference only. '+note}
 p['provenance']['wageAdjustment']={'status':'assumed','source':'Scenario elasticity; broad historical EU/US reference in EC Economic Papers 247 (2006), p.38','url':prior,'parameterValue':.8,'note':'0.8 is a common modelling assumption, NOT a verified country-specific coefficient. The historical EU/US study is a broad reference, not an estimate of this exact mechanism in every country. China and individual EU countries have no matched causal estimate here. Applies to new annual technology/human-capital changes, with separate producer-price indexation. Firm-level wage-premium elasticities identify a different relationship and are not substituted.'}
 rows.append({'country':code,'value':value,**provenance})
(root/'dist/data/profiles.json').write_text(json.dumps(profiles,indent=2,ensure_ascii=False)+'\n')
report={'openingYear':2023,'retrievedAt':'2026-12-10','statusCounts':{s:sum(x['status']==s for x in rows) for s in ['observed','assumed','design']},'sources':[{'url':ec,'table':'A.3','observationYear':2023,'published':'2026-07-23'},{'url':oecd,'series':'MIN2AVE / MEDIAN','observationYear':2023},{'url':eurostat,'use':'Institutional absence of a common statutory floor'},{'url':prior,'use':'Broad historical prior only, not country causal calibration'}],'method':'Pinned published ratios, with scope and estimates disclosed. No mismatched-period annualisation, no division by household disposable income or mean rather than median earnings. Revised 2023 vintages retrieved in 2026 are not as-of-2023 data. Chinese ratio and linkage coefficients remain explicit assumptions.','countries':rows}
(root/'dist/data/wage_floor_evidence.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
(root/'research/wage_floor/input_observations.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(report['statusCounts'])
