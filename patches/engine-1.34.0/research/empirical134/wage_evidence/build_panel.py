"""Read-only evidence extraction. No model parameters are changed."""
from pathlib import Path
import json, hashlib, math
import pandas as pd
import numpy as np
ROOT=Path(__file__).resolve().parent
REPO=Path(__file__).resolve().parents[3]
profiles=json.loads((REPO/'dist/data/profiles.json').read_text())
ISO_TO_EU={'AUT':'AT','BEL':'BE','BGR':'BG','HRV':'HR','CYP':'CY','CZE':'CZ','DNK':'DK','EST':'EE','FIN':'FI','FRA':'FR','DEU':'DE','GRC':'EL','HUN':'HU','IRL':'IE','ITA':'IT','LVA':'LV','LTU':'LT','LUX':'LU','MLT':'MT','NLD':'NL','POL':'PL','PRT':'PT','ROU':'RO','SVK':'SK','SVN':'SI','ESP':'ES','SWE':'SE','EU27':'EU27_2020'}
class JS:
 def __init__(self,name):
  self.name=name;self.d=json.loads((ROOT/name).read_text());self.ids=self.d['id'];self.sizes=self.d['size'];self.axes={i:self.d['dimension'][i]['category']['index'] for i in self.ids}
 def get(self,**coord):
  off=0
  for dim,size in zip(self.ids,self.sizes):
   cats=self.axes[dim];key=coord.get(dim)
   if key is None:
    if len(cats)!=1: raise ValueError(f'{self.name}: missing {dim}')
    key=next(iter(cats))
   if key not in cats:return None,None,None
   off=off*size+cats[key]
  v=self.d.get('value',{}).get(str(off));s=self.d.get('status',{}).get(str(off),'')
  return v,s,off
nom=JS('eurostat_income_nominal.json');real=JS('eurostat_gdp_real.json');hours=JS('eurostat_hours.json');pubprod=JS('eurostat_productivity.json');hicp=JS('eurostat_hicp.json');pubcomp=JS('eurostat_compensation_hour.json')
pwtpath=REPO/'research/source_snapshots/pwt110.xlsx'
pwt=pd.read_excel(pwtpath,sheet_name='Data');pwt=pwt.set_index(['countrycode','year'])
bls=pd.read_csv(ROOT/'bls_nonfarm_annual_data.txt',sep='\t');bls.columns=bls.columns.str.strip();bls['series_id']=bls.series_id.str.strip();bls['period']=bls.period.str.strip();bls['footnote_codes']=bls.footnote_codes.fillna('').str.strip();bls=bls[bls.period=='Q05'].set_index(['series_id','year'])
blsmeta=pd.read_csv(ROOT/'bls_nonfarm_series.txt',sep='\t',dtype=str);blsmeta.columns=blsmeta.columns.str.strip();blsmeta=blsmeta.apply(lambda x:x.str.strip())
ids={'bls_productivity_index':'PRS85006093','bls_nominal_compensation_hour_index':'PRS85006103','bls_output_deflator_index':'PRS85006143','bls_consumer_real_compensation_hour_index':'PRS85006153'}
def getbls(series,year):
 if (series,year) not in bls.index:return None,''
 r=bls.loc[(series,year)];return float(r.value),r.footnote_codes
obs=[];rows=[];reconc=[]
for p in profiles:
 code=p['code'];geo=ISO_TO_EU.get(code)
 for year in range(1995,2026):
  r={'code':code,'country':p['name'],'year':year,'scope':'total economy' if geo else ('nonfarm business auxiliary only' if code=='USA' else 'no matched employee-hour wage source'),'primary_wage_status':'derived from official D11 and employee hours' if geo else 'unsupported','aggregate':code=='EU27'}
  flags={};ix={}
  if geo:
   data={}
   for name,src,coord in [
    ('wages_salaries',nom,{'na_item':'D11'}),('employee_compensation',nom,{'na_item':'D1'}),('gdp_nominal',nom,{'na_item':'B1GQ'}),('gdp_real',real,{}),('hours_employee',hours,{'na_item':'SAL_DC'}),('hours_total',hours,{'na_item':'EMP_DC'}),('published_productivity_index',pubprod,{}),('published_compensation_hour',pubcomp,{}),('hicp_inflation',hicp,{})]:
    v,s,idx=src.get(geo=geo,time=str(year),**coord);data[name]=v;flags[name]=s;ix[name]={'file':src.name,'flat_index':idx,'raw_status':s}
   r.update(data)
   if all(data.get(k) is not None and data[k]>0 for k in ['wages_salaries','employee_compensation','gdp_nominal','gdp_real','hours_employee','hours_total']):
    r['gdp_deflator']=data['gdp_nominal']/data['gdp_real']
    r['nominal_wage_hour']=1000*data['wages_salaries']/data['hours_employee']
    r['producer_real_wage_hour']=r['nominal_wage_hour']/r['gdp_deflator']
    r['nominal_compensation_hour']=1000*data['employee_compensation']/data['hours_employee']
    r['producer_real_compensation_hour']=r['nominal_compensation_hour']/r['gdp_deflator']
    r['productivity_hour']=1000*data['gdp_real']/data['hours_total']
    if data['published_compensation_hour'] and data['published_compensation_hour']>0:
     reconc.append({'code':code,'year':year,'check':'compensation_hour_vs_Eurostat_published_NAC','derived':r['nominal_compensation_hour'],'published':data['published_compensation_hour'],'relative_error':r['nominal_compensation_hour']/data['published_compensation_hour']-1})
   r['raw_status_flags']='|'.join(f'{k}:{v}' for k,v in flags.items() if v)
   r['unflagged_is_not_observation_certification']=True
   obs.append({'code':code,'year':year,'coordinates':{'freq':'A','geo':geo,'time':str(year)},'series':ix})
  if (code,year) in pwt.index:
   z=pwt.loc[(code,year)]
   for v in ['rgdpna','emp','avh','hc','rtfpna','labsh']:
    r['pwt_'+v]=None if pd.isna(z[v]) else float(z[v])
   if r.get('pwt_rtfpna') and r.get('pwt_hc'):r['pwt_tfp_hc_proxy']=r['pwt_rtfpna']*r['pwt_hc']
   if r.get('pwt_rgdpna') and r.get('pwt_emp') and r.get('pwt_avh'):r['pwt_productivity_hour']=r['pwt_rgdpna']/(r['pwt_emp']*r['pwt_avh'])
  if code=='USA':
   bflags={}
   for key,series in ids.items():r[key],bflags[series]=getbls(series,year)
   if r.get('bls_nominal_compensation_hour_index') and r.get('bls_output_deflator_index'):
    r['bls_producer_real_compensation_hour_index']=100*r['bls_nominal_compensation_hour_index']/r['bls_output_deflator_index']
   r['bls_raw_status_flags']='|'.join(f'{k}:{v}' for k,v in bflags.items() if v)
  rows.append(r)
df=pd.DataFrame(rows).sort_values(['code','year']).reset_index(drop=True)
for src,out in [('producer_real_wage_hour','wage_producer_growth'),('producer_real_compensation_hour','compensation_producer_growth'),('nominal_wage_hour','wage_nominal_growth'),('productivity_hour','productivity_growth'),('pwt_tfp_hc_proxy','pwt_tfp_hc_growth'),('pwt_productivity_hour','pwt_productivity_growth'),('bls_productivity_index','bls_productivity_growth'),('bls_producer_real_compensation_hour_index','bls_compensation_producer_growth'),('bls_consumer_real_compensation_hour_index','bls_compensation_consumer_growth')]:
 df[out]=100*np.log(df[src]/df.groupby('code')[src].shift(1))
for g in ['productivity_growth','pwt_tfp_hc_growth','pwt_productivity_growth','wage_producer_growth','bls_productivity_growth']:
 for lag in [1,2]:df[g+'_lag'+str(lag)]=df.groupby('code')[g].shift(lag)
df['wage_consumer_growth']=df['wage_nominal_growth']-100*np.log1p(df['hicp_inflation']/100)
# Published national-account productivity index, independently rebased in 2020.
for code,part in df.groupby('code'):
 base=part.loc[part.year==2020,'productivity_hour']
 if len(base) and pd.notna(base.iloc[0]):
  for idx,r in part.iterrows():
   if pd.notna(r.get('productivity_hour')) and pd.notna(r.get('published_productivity_index')):
    derived=100*r.productivity_hour/base.iloc[0]
    reconc.append({'code':code,'year':int(r.year),'check':'productivity_vs_Eurostat_published_I20','derived':derived,'published':r.published_productivity_index,'relative_error':derived/r.published_productivity_index-1})
df.to_csv(ROOT/'annual_panel_all30.csv',index=False,float_format='%.12g')
(ROOT/'eurostat_observation_coordinates.json').write_text(json.dumps(obs,indent=2)+'\n')
coverage=[]
for p in profiles:
 code=p['code'];s=df[df.code==code]
 def span(col):
  q=s.loc[s[col].notna(),'year'];return {'n':len(q),'first':int(q.min()) if len(q) else None,'last':int(q.max()) if len(q) else None}
 coverage.append({'code':code,'country':p['name'],'primary_definition':'D11 gross wages and salaries per domestic employee hour / GDP deflator' if code in ISO_TO_EU else None,'employee_gross_hour_wage':span('producer_real_wage_hour'),'productivity_hour':span('productivity_hour'),'pwt_tfp_hc_proxy':span('pwt_tfp_hc_proxy'),'pwt_productivity_hour':span('pwt_productivity_hour'),'us_nonfarm_compensation_auxiliary':span('bls_producer_real_compensation_hour_index'),'training_complete_lag12_rows':int(s[(s.year>=1998)&(s.year<=2018)][['wage_producer_growth','productivity_growth_lag1','productivity_growth_lag2']].notna().all(axis=1).sum()),'validation_complete_lag12_rows':int(s[(s.year>=2019)&(s.year<=2023)][['wage_producer_growth','productivity_growth_lag1','productivity_growth_lag2']].notna().all(axis=1).sum()),'note':('Aggregate not pooled with members.' if code=='EU27' else 'Auxiliary compensation includes benefits and imputed proprietor compensation; not employee gross wages, nonfarm sector only.' if code=='USA' else 'PWT labour shares do not identify employee wages. NBS urban-unit annual wages exclude non-unit workers and lack matched employee-hours/total-economy scope here.' if code=='CHN' else 'Official total-economy domestic-concept national accounts; full status flags retained.')})
(ROOT/'coverage_all30.json').write_text(json.dumps(coverage,indent=2)+'\n')
rec=pd.DataFrame(reconc);rec.to_csv(ROOT/'reconciliation.csv',index=False)
summary=rec.groupby('check').relative_error.agg(['count','min','max','mean']).to_dict('index')
(ROOT/'extraction_checks.json').write_text(json.dumps({'reconciliations':summary,'country_count':df.code.nunique(),'rows':len(df),'matched_EU_presets':sum(x['employee_gross_hour_wage']['n']>0 for x in coverage),'nominal_gross_wage_unit':'national currency per hour worked by employees','producer_real_wage_unit':'2020 national currency per hour worked by employees','productivity_unit':'2020 national currency GDP per hour worked by employees and self-employed','growth_unit':'100*natural-log annual change (log percentage points)','pwt_source_workbook':{'path':str(pwtpath),'sha256':hashlib.sha256(pwtpath.read_bytes()).hexdigest(),'metadata':json.loads((REPO/'research/source_snapshots/TURNOVER_MANIFEST.json').read_text())},'primary_years':'1995–2025 where reported; missing left missing','flags_note':'Raw Eurostat status strings preserved for every input and coordinate. Empty status is not a declaration that all observations are directly observed; national accounts are estimates and revised series. No interpolation added.'},indent=2)+'\n')
print(json.dumps(summary,indent=2))
print(pd.DataFrame([{'code':x['code'],'wage_n':x['employee_gross_hour_wage']['n'],'wage_first':x['employee_gross_hour_wage']['first'],'wage_last':x['employee_gross_hour_wage']['last'],'train_n':x['training_complete_lag12_rows'],'validation_n':x['validation_complete_lag12_rows']} for x in coverage]).to_string(index=False))
