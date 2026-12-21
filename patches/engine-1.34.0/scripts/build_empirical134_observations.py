"""Definition-matched observations for retrospective guardrails, not a holdout."""
from pathlib import Path
import gzip,json,shutil
root=Path(__file__).resolve().parents[1];r=root/'research/empirical134';src=r/'sources'
def read(p):return json.loads(Path(p).read_text())
def stat(name):return json.loads(gzip.decompress((src/(name+'.gz')).read_bytes()))
def value(d,**sel):
 n=0
 for key,size in zip(d['id'],d['size']):
  codes=d['dimension'][key]['category']['index'];code=sel.get(key)
  if code is None:
   if len(codes)!=1:return None
   code=next(iter(codes))
  if code not in codes:return None
  n=n*size+codes[code]
 v=d['value'].get(str(n));flag=d.get('status',{}).get(str(n),'')
 return None if v is None or any(x in flag for x in ['b','d']) else v
profiles=read(root/'dist/data/profiles.json');gdp=stat('gdp_volume');inv=stat('investment_volume');emp=stat('employment_15_64');cpi=stat('consumer_inflation');gini=stat('disposable_gini')
macro=read(root/'dist/data/macro_external_benchmarks.json')['countries']
extra=read(root/'research/trade_bid_candidates/us_china_gdp_observations.json')['observations']
hpi=read(root/'research/housing_tfp_1_31/hpi_observations.json')['observations']
fiscal=read(root/'dist/data/latest_fiscal_references.json')['countries'];rows=[];openingTargets={}
wages=read(r/'wage_guard_observations.json');wageCountries={x['code']:x for x in wages['countries']}
for p in profiles:
 base={'geo':p['geo'],'time':'2023'}
 openingTargets[p['code']]={'gdpGrowth':value(gdp,**base),'inflation':p['params'].get('initialInflation'),'employmentPopulation':value(emp,**base,indic_em='EMP_LFS'),'participationRate':value(emp,**base,indic_em='ACT'),'investmentGrowth':value(inv,**base),'currentAccountGDP':macro[p['code']].get('currentAccountGDP'),'incomeGini':p['params'].get('initialIncomeGini'),'housePriceIndex':100,'publicDeficitGDP':fiscal[p['code']].get('openingDeficitGDP'),'publicDebtGDP':p['params'].get('initialPublicDebt')}
 ot=openingTargets[p['code']]
 ot['unemployment']=100*(1-ot['employmentPopulation']/ot['participationRate']) if ot['employmentPopulation']is not None and ot['participationRate'] else None
 for year in [2024,2025]:
  kw={'geo':p['geo'],'time':str(year)}
  x={'country':p['code'],'year':year,'gdpGrowth':value(gdp,**kw),'inflation':value(cpi,**kw),'employmentPopulation':value(emp,**kw,indic_em='EMP_LFS'),'participationRate':value(emp,**kw,indic_em='ACT'),'investmentGrowth':value(inv,**kw),'currentAccountGDP':macro[p['code']].get('recentCurrentAccountGDP',{}).get(str(year))}
  x['unemployment']=100*(1-x['employmentPopulation']/x['participationRate']) if x['employmentPopulation']is not None and x['participationRate'] else None
  x['incomeGini']=value(gini,geo=p['geo'],time=str(year+1))
  if x['incomeGini']is not None:x['incomeGini']/=100
  wage=wageCountries.get(p['code'],{}).get('years',{}).get(str(year),{})
  x['wageGrowth']=wage.get('realGrossHourlyWageGrowthPct') if not wage.get('breakCurrentEndpoint') and not wage.get('definitionDiffersEitherEndpoint') else None
  if p['code'] in ['USA','CHN']:
   x['gdpGrowth']=next((z['realGDPGrowthPct'] for z in extra if z['country']==p['code'] and z['year']==year),None)
   x['inflation']={'USA':{2024:2.9,2025:2.6},'CHN':{2024:.2,2025:0}}[p['code']][year]
  h=hpi.get(p['code'],{});x['housePriceIndex']=100*h[str(year)]/h['2023'] if h.get(str(year)) and h.get('2023') else None
  f=fiscal[p['code']]['latest']
  for key,source in [('publicDeficitGDP','deficitGDP'),('publicDebtGDP','debtGDP'),('publicTotalRevenueGDP','revenueGDP'),('publicTotalExpenditureGDP','expenditureGDP')]:x[key]=f.get(source) if f['year']==year else None
  rows.append(x)
report={'openingYear':2023,'evaluationYears':[2024,2025],'rows':rows,'openingTargets':openingTargets,'coverage':{k:sum(x.get(k)is not None for x in rows) for k in rows[0] if k not in ['country','year']},'sources':json.loads((src/'manifest.json').read_text()),'additionalSources':[
 {'variables':['USA inflation'],'url':'https://www.bls.gov/regions/southwest/data/consumerpriceindexaahistorical_southwest_table.htm','selection':'US city average, all items CPI-U annual average percent changes,2024=2.9,2025=2.6. Rounded official values, not December/December.'},
 {'variables':['CHN inflation'],'url':'https://www.stats.gov.cn/english/PressRelease/202501/t20250114_1958199.html','selection':'2024 annual average CPI +0.2%.'},
 {'variables':['CHN inflation'],'url':'https://www.stats.gov.cn/english/PressRelease/202601/t20260119_1962328.html','selection':'2025 annual CPI unchanged.'},
 {'variables':['currentAccountGDP'],'file':'dist/data/macro_external_benchmarks.json','note':'Retained primary-source ratios; same source definitions as1.33.'},
 {'variables':['housePriceIndex'],'file':'research/housing_tfp_1_31/hpi_observations.json','note':'Eurostat/BIS annual nominal HPI rebased to2023. Official prices include land; model structures-only index is a coverage proxy.'},
 {'variables':['publicDeficitGDP','publicDebtGDP','publicTotalRevenueGDP','publicTotalExpenditureGDP'],'file':'dist/data/latest_fiscal_references.json','note':'Same-scope S13/BEA/MOF definitions; missing matched debt remains missing.'}],
 'wageSources':wages['sources'],'limitations':['Revised data downloaded December2026.2024/25 outcomes have been repeatedly examined during model development: this is a retrospective multi-outcome deterioration check, not untouched forecast validation.','EU27 overlaps members and is reported separately. Seed means supply one prediction per country-year; seeds are not additional empirical observations.','Missing or non-comparable data are omitted and explicitly counted. b/d source flags excluded; source publication and estimate flags remain in frozen raw responses.','Employment/participation comparisons are ages15–64 for European countries. No all-age US or urban-China unemployment statistic is substituted. Unemployment is derived from the same rounded employment/participation shares.','Income Gini: EU-SILC survey year is mapped to preceding income-reference year, matching the prior source convention. Equivalence scales, household sizes and some survey periods differ from equal-weight model groups.','Real gross hourly wage growth uses GDP-deflated funded payroll/all paid hours in the model versus D11/all employee hours actually worked in the national accounts. Public-sector coverage and paid/worked hours differ; it is an approximate guard, not exact wage validation. Provisional endpoint flags remain in the wage source artifact.','Housing index excludes land in the model; investment includes represented business and dwelling fixed investment; these remain model-to-observation mappings, not complete national-account replicas.']}
(root/'dist/data/empirical134_observations.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'coverage':report['coverage'],'countryYears':len(rows)}))
