from pathlib import Path
import pandas as pd,numpy as np,json
ROOT=Path(__file__).resolve().parent
p=pd.read_csv(ROOT/'annual_panel_with_eligibility.csv')
req=['wage_producer_growth','productivity_growth_lag1','productivity_growth_lag2']
n=p[(~p.code.isin(['EU27','USA','CHN'])) & p.matched_flags_eligible & p[req].notna().all(axis=1)]
t=n[n.year.between(1998,2018)];v=n[n.year.between(2019,2023)]
def fit(d):
 x=d.productivity_growth_lag1.to_numpy();y=d.wage_producer_growth.to_numpy();return float(x@y/(x@x))
def score(d,b):
 e=b*d.productivity_growth_lag1.to_numpy()-d.wage_producer_growth.to_numpy();return {'n':len(d),'rmse_logpp':float(np.sqrt(np.mean(e**2))),'mae_logpp':float(np.mean(abs(e))),'bias_logpp':float(np.mean(e))}
rows=[]
for name,tt,vv in [
 ('primary',t,v),
 ('train_start_2001',t[t.year>=2001],v),
 ('exclude_Ireland_from_train_and_validate',t[t.code!='IRL'],v[v.code!='IRL']),
 ('exclude_known_gross_wage_SSC_reclassifications',t[~((t.code=='ROU')&(t.year==2018))],v[~((v.code=='LTU')&(v.year==2019))]),
 ('non_pandemic_validation_only',t,v[~v.year.isin([2020,2021])]),
 ('2020_2021_validation_only',t,v[v.year.isin([2020,2021])]),
]:
 b=fit(tt);rows.append({'check':name,'fitted_lag1':b,'train_n':len(tt),'baseline_0.8':score(vv,.8),'fitted':score(vv,b)})
# Fixed effects demonstrate dependence of the association on handling trend heterogeneity.
x=t.productivity_growth_lag1.to_numpy();y=t.wage_producer_growth.to_numpy();C=pd.get_dummies(t.code,dtype=float).to_numpy();Cdrop=C[:,1:]
B=np.linalg.lstsq(np.column_stack([C,x]),y,rcond=None)[0];bfe=float(B[-1]);fe=dict(zip(sorted(t.code.unique()),B[:-1].tolist()));pred=np.array([fe[c] for c in v.code])+bfe*v.productivity_growth_lag1.to_numpy();e=pred-v.wage_producer_growth.to_numpy()
rows.append({'check':'country_intercepts_plus_lagged_productivity','beta':bfe,'validation_n':len(v),'validation_rmse_logpp':float(np.sqrt(np.mean(e**2))),'validation_mae_logpp':float(np.mean(abs(e))),'validation_bias_logpp':float(np.mean(e)),'limitation':'This adds 27 fitted country intercepts. It cannot map to the one-parameter engine rule.'})
Y=pd.get_dummies(t.year,dtype=float).to_numpy()[:,1:];btw=np.linalg.lstsq(np.column_stack([C,Y,x]),y,rcond=None)[0][-1]
rows.append({'check':'country_and_year_intercepts_descriptive_train_only','beta':float(btw),'limitation':'Future year effects cannot be forecast by this regression; no holdout score reported.'})
out={'status':'Exploratory robustness after inspecting the primary temporal holdout. These checks do not constitute an untouched second validation set. No tuning or default replacement follows.','known_institutional_events':[{'code':'LTU','year':2019,'concept_warning':'Gross earnings mechanically indexed ×1.289 due changed employer/employee SSC rates; this is not technology-linked pay growth.','source':'https://osp.stat.gov.lt/en/darbo-rinka-lietuvoje-2020/darbo-uzmokestis-darbo-sanaudos-ir-streikai/darbo-uzmokestis-darbo-laikas-ir-darbo-sanaudos','raw_download_status':'403; source available through web search tool and opened/cited there'},{'code':'ROU','year':2018,'concept_warning':'Employer social-security and health contributions shifted to employee and reflected in gross nominal earnings.','source':'https://ec.europa.eu/eurostat/cache/metadata/en/lci_esqrs_ro.htm','raw_file':'romania_wage_reform_official.html'}],'checks':rows}
(ROOT/'robustness_checks.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out,indent=2))
