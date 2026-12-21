"""Compact held-out annual gross hourly wage targets; no model edits."""
from pathlib import Path
import json,math,hashlib
import pandas as pd
R=Path(__file__).resolve().parent
p=pd.read_csv(R/'annual_panel_all30.csv');p=p.set_index(['code','year'])
cov=json.loads((R/'coverage_all30.json').read_text());obs=json.loads((R/'eurostat_observation_coordinates.json').read_text());obs={(o['code'],o['year']):o for o in obs}
keys=['wages_salaries','gdp_nominal','gdp_real','hours_employee']
def pct(a,b):return float(100*(a/b-1))
def statuses(code,year):
 return {k:obs[(code,year)]['series'][k]['raw_status'] for k in keys if obs[(code,year)]['series'][k]['raw_status']}
rows=[];countries=[]
for c in cov:
 code=c['code'];entry={'code':code,'country':c['country'],'pooledNationalScoreEligible':code not in ['EU27','USA','CHN'],'years':{}}
 for year in [2024,2025]:
  cur=p.loc[(code,year)];prev=p.loc[(code,year-1)]
  if pd.notna(cur.producer_real_wage_hour) and pd.notna(prev.producer_real_wage_hour):
   cs=statuses(code,year);ps=statuses(code,year-1);allflags=''.join(cs.values())+''.join(ps.values())
   z={'realGrossHourlyWageGrowthPct':pct(cur.producer_real_wage_hour,prev.producer_real_wage_hour),'realGrossHourlyWageGrowthLogPp':float(cur.wage_producer_growth),'nominalGrossHourlyWageGrowthPct':pct(cur.nominal_wage_hour,prev.nominal_wage_hour),'GDPDeflatorGrowthPct':pct(cur.gdp_deflator,prev.gdp_deflator),'employeeHoursGrowthPct':pct(cur.hours_employee,prev.hours_employee),'sourceStatusCurrent':cs,'sourceStatusPrevious':ps,'provisionalEitherEndpoint':'p' in allflags,'breakCurrentEndpoint':'b' in ''.join(cs.values()),'definitionDiffersEitherEndpoint':'d' in allflags,'status':'derived_revised_national_accounts'}
   entry['years'][str(year)]=z
   rows.append({'code':code,'country':c['country'],'year':year,'pooledNationalScoreEligible':entry['pooledNationalScoreEligible'],**{k:v for k,v in z.items() if not isinstance(v,dict)},'sourceStatusCurrent':json.dumps(cs,sort_keys=True),'sourceStatusPrevious':json.dumps(ps,sort_keys=True)})
  else:entry['years'][str(year)]={'realGrossHourlyWageGrowthPct':None,'status':'unsupported_matched_total_economy_employee_hour_gross_wages'}
 countries.append(entry)
manifest=json.loads((R/'download_manifest.json').read_text())
sources=[{k:m[k] for k in ['file','url','sha256','updated','retrievedAt'] if k in m} for m in manifest if m['file'] in ['eurostat_income_nominal.json','eurostat_gdp_real.json','eurostat_hours.json']]
out={'concept':'Annual total-economy domestic-concept gross wages and salaries (D11) per employee hour worked, deflated by national-accounts GDP implicit deflator.','dataFormula':'Wreal_t = (1000*D11_CP_MNAC_t/SAL_DC_THS_HW_t) / (B1GQ_CP_MNAC_t/B1GQ_CLV20_MNAC_t). GrowthPct_t=100*(Wreal_t/Wreal_(t−1)−1).','years':[2024,2025],'growthUnit':'ordinary annual percent change; separate LogPp column is100*ln(level ratio).','sourceVintage':'Eurostat datasets updated2026-12-18; retrieved2026-12-20. Revised/provisional temporal outcomes, not an as-of2023 forecast vintage. Empty raw status is not a guarantee of directly observed/error-free data.','sources':sources,'coverage':{'EuropeanPresets':28,'nationalCountriesPooled':27,'nationalYearObservations':54,'EU27AggregateYearObservationsSeparate':2,'unsupportedPrimaryWagePresets':['USA','CHN']},'modelMapping':{'nominalGrossHourlyWage':'row.wages / row.effectiveHours','paidHours':'row.effectiveHours = row.productionHours + row.researchHours; this includes funded business R&D hours. Do not divide wages only by productionHours.','closestExistingContractMetric':'100*((row.wages/(row.effectiveHours*row.producerPrice))/(previousRow.wages/(previousRow.effectiveHours*previousRow.producerPrice))-1). This should match row.realHourlyWageGrowth when payroll reconciles.','GDPDeflatorConsistentExtraOutcome':'deflator_t=row.nominalOutput/row.output; realHourly_t=row.wages/row.effectiveHours/deflator_t; growth=100*(realHourly_t/realHourly_previous−1). Prefer this mapping for a GDP-deflator-based target if the model GDP numerator/denominator share its published scope.','scopeDifference':'Eurostat D11 covers all domestic employees in market/nonmarket economy and hours actually worked, including public-sector employees, and broad ESA wages/salaries. Model wages are funded gross business-firm cash payroll (including R&D), with income withholding; the model has no corresponding explicit public-sector workforce or self-employed wage compensation, and no separate paid-leave adjustment. Its producerPrice is a goods producer price, not the total-economy GDP deflator.','scoringUse':'Guarded approximate additional outcome only. Do not describe this as an exact concept match, or use it alone to claim overall forecast improvement. Report mean bias/country deteriorations as well as pooled RMSE/MAE. Keep EU27 separate from member pooling; keep USA/China missing.'},'countries':countries}
(R/'eurostat_real_gross_hourly_wage_growth_2024_2025.json').write_text(json.dumps(out,indent=2,allow_nan=False)+'\n')
d=pd.DataFrame(rows);d.to_csv(R/'eurostat_real_gross_hourly_wage_growth_2024_2025.csv',index=False,float_format='%.12g')
assert len(d)==56 and d.code.nunique()==28
assert len(d[d.pooledNationalScoreEligible])==54
for z in rows:
 assert abs(z['realGrossHourlyWageGrowthPct']-100*math.expm1(z['realGrossHourlyWageGrowthLogPp']/100))<1e-8
print(d.pivot(index='code',columns='year',values='realGrossHourlyWageGrowthPct').round(6).to_string())
print('provisional annual target endpoints',int(d.provisionalEitherEndpoint.sum()),'of',len(d))
print('saved compact JSON bytes',(R/'eurostat_real_gross_hourly_wage_growth_2024_2025.json').stat().st_size)
