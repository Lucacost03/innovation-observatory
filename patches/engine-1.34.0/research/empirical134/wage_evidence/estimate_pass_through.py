"""Frozen temporal split; retrospective predictive associations, never causal estimates."""
from pathlib import Path
import json, math
import numpy as np
import pandas as pd
from scipy.stats import t as student_t
from scipy.optimize import minimize
ROOT=Path(__file__).resolve().parent
PANEL=pd.read_csv(ROOT/'annual_panel_all30.csv')
observations=json.loads((ROOT/'eurostat_observation_coordinates.json').read_text())
statuses={(o['code'],o['year']):{k:v['raw_status'] for k,v in o['series'].items()} for o in observations}
# A break affects the change into the flagged year. A definition-differs flag
# excludes a growth interval if either endpoint has the flag.
def flags(code,year,keys,flag):return any(flag in statuses.get((code,year),{}).get(k,'') for k in keys)
def eligible(code,year,maxlag=2):
 wagekeys=['wages_salaries','gdp_nominal','gdp_real','hours_employee']
 prodkeys=['gdp_real','hours_total']
 if flags(code,year,wagekeys,'b') or any(flags(code,y,wagekeys,'d') for y in [year,year-1]):return False
 for lag in range(1,maxlag+1):
  yy=year-lag
  if flags(code,yy,prodkeys,'b') or any(flags(code,y,prodkeys,'d') for y in [yy,yy-1]):return False
 return True
PANEL['matched_flags_eligible']=[eligible(r.code,int(r.year)) for r in PANEL.itertuples()]
# Include provisional and estimated figures; label them and show later sensitivity.
PANEL['provisional_in_wage_or_predictors']=[any(flags(r.code,y,['wages_salaries','gdp_nominal','gdp_real','hours_employee','hours_total'],'p') for y in range(int(r.year)-3,int(r.year)+1)) for r in PANEL.itertuples()]
REQUIRED=['wage_producer_growth','productivity_growth_lag1','productivity_growth_lag2']
NATIONAL=PANEL[(~PANEL.code.isin(['EU27','USA','CHN'])) & PANEL.matched_flags_eligible & PANEL[REQUIRED].notna().all(axis=1)].copy()
TRAIN=NATIONAL[NATIONAL.year.between(1998,2018)].copy()
VALID=NATIONAL[NATIONAL.year.between(2019,2023)].copy()
LATER=NATIONAL[NATIONAL.year.between(2024,2025)].copy()
# Two-way clustered country/year sandwich: sparse groups and common shocks remain a limitation.
def fit_ols(train,cols,y='wage_producer_growth'):
 X=train[cols].to_numpy(float);Y=train[y].to_numpy(float);B=np.linalg.lstsq(X,Y,rcond=None)[0];e=Y-X@B;n,k=X.shape;bread=np.linalg.pinv(X.T@X)
 def cluster_meat(groups):
  uniq=np.unique(groups);m=np.zeros((k,k))
  for g in uniq:
   v=(X[groups==g]*e[groups==g,None]).sum(axis=0);m+=np.outer(v,v)
  return m*(len(uniq)/(len(uniq)-1))*((n-1)/(n-k))
 meat_i=(X*e[:,None]).T@(X*e[:,None])*n/(n-k)
 cov=bread@(cluster_meat(train.code.to_numpy())+cluster_meat(train.year.to_numpy())-meat_i)@bread
 se=np.sqrt(np.maximum(np.diag(cov),0));df=min(train.code.nunique(),train.year.nunique())-1;crit=student_t.ppf(.975,df)
 return {'coefficients':dict(zip(cols,B.tolist())),'two_way_cluster_se':dict(zip(cols,se.tolist())),'approx95_ci':{c:[float(b-crit*s),float(b+crit*s)] for c,b,s in zip(cols,B,se)},'n':n,'countries':train.code.nunique(),'years':train.year.nunique(),'ci_df':int(df),'fit_year_min':int(train.year.min()),'fit_year_max':int(train.year.max())},B
f1,b1=fit_ols(TRAIN,['productivity_growth_lag1'])
f2,b2=fit_ols(TRAIN,['productivity_growth_lag1','productivity_growth_lag2'])
X=TRAIN[['productivity_growth_lag1','productivity_growth_lag2']].to_numpy();Y=TRAIN.wage_producer_growth.to_numpy()
opt=minimize(lambda b:np.mean((Y-X@b)**2),np.clip(b2,0,.5),bounds=[(0,1),(0,1)],constraints=[{'type':'ineq','fun':lambda b:1-b.sum()}],method='SLSQP',options={'ftol':1e-14,'maxiter':1000})
b2c=opt.x
countrymean=TRAIN.groupby('code').wage_producer_growth.mean().to_dict()
models={
 'zero_real_growth':lambda d:np.zeros(len(d)),
 'baseline_0.8_prior_productivity_growth':lambda d:.8*d.productivity_growth_lag1.to_numpy(),
 'fitted_lag1_unconstrained':lambda d:float(b1[0])*d.productivity_growth_lag1.to_numpy(),
 'fitted_lag1_0to1':lambda d:float(np.clip(b1[0],0,1))*d.productivity_growth_lag1.to_numpy(),
 'fitted_lag12_unconstrained':lambda d:d[['productivity_growth_lag1','productivity_growth_lag2']].to_numpy()@b2,
 'fitted_lag12_nonnegative_sum_le1':lambda d:d[['productivity_growth_lag1','productivity_growth_lag2']].to_numpy()@b2c,
 'country_mean_train_growth':lambda d:np.array([countrymean.get(c,0) for c in d.code]),
}
metrics=[];prediction_rows=[]
def metric(d,pred):
 e=pred-d.wage_producer_growth.to_numpy();return {'n':len(d),'countries':d.code.nunique(),'rmse_logpp':float(np.sqrt(np.mean(e**2))),'mae_logpp':float(np.mean(np.abs(e))),'bias_logpp':float(np.mean(e))}
for split,d in [('train_1998_2018',TRAIN),('validation_2019_2023',VALID),('later_2024_2025',LATER)]:
 for name,model in models.items():
  pred=model(d);metrics.append({'split':split,'model':name,**metric(d,pred)})
  for (idx,r),yhat in zip(d.iterrows(),pred):prediction_rows.append({'split':split,'model':name,'code':r.code,'year':int(r.year),'target':r.wage_producer_growth,'prediction':float(yhat),'error':float(yhat-r.wage_producer_growth),'provisional':bool(r.provisional_in_wage_or_predictors)})
# Comparisons by country and by held-out year; no aggregate/members double counting.
pred=pd.DataFrame(prediction_rows);pred.to_csv(ROOT/'split_predictions.csv',index=False,float_format='%.12g')
pd.DataFrame(metrics).to_csv(ROOT/'split_scores.csv',index=False,float_format='%.12g')
country_scores=[];year_scores=[]
for (split,name,code),d in pred.groupby(['split','model','code']):country_scores.append({'split':split,'model':name,'code':code,'n':len(d),'rmse_logpp':np.sqrt(np.mean(d.error**2)),'mae_logpp':np.mean(abs(d.error)),'bias_logpp':d.error.mean()})
for (split,name,year),d in pred.groupby(['split','model','year']):year_scores.append({'split':split,'model':name,'year':int(year),'n':len(d),'rmse_logpp':np.sqrt(np.mean(d.error**2)),'mae_logpp':np.mean(abs(d.error)),'bias_logpp':d.error.mean()})
pd.DataFrame(country_scores).to_csv(ROOT/'country_scores.csv',index=False,float_format='%.12g');pd.DataFrame(year_scores).to_csv(ROOT/'year_scores.csv',index=False,float_format='%.12g')
# Bootstrapping whole countries preserves their time dependence, but does not
# quantify five-year calendar-shock uncertainty; report that limitation.
rng=np.random.default_rng(20261220);codes=sorted(TRAIN.code.unique());boot=[]
for j in range(2000):
 draw=rng.choice(codes,len(codes),replace=True)
 btrain=pd.concat([TRAIN[TRAIN.code==c] for c in draw],ignore_index=True)
 bval=pd.concat([VALID[VALID.code==c] for c in draw],ignore_index=True)
 xx=btrain[['productivity_growth_lag1','productivity_growth_lag2']].to_numpy();yy=btrain.wage_producer_growth.to_numpy();bb=np.linalg.lstsq(xx,yy,rcond=None)[0]
 bl=float(np.linalg.lstsq(xx[:,:1],yy,rcond=None)[0][0]);vp=bval[['productivity_growth_lag1','productivity_growth_lag2']].to_numpy();vy=bval.wage_producer_growth.to_numpy();be=.8*vp[:,0]-vy;ce=np.clip(bl,0,1)*vp[:,0]-vy
 boot.append({'lag1':bl,'lag1_from_lag12':bb[0],'lag2_from_lag12':bb[1],'lag12_total':bb.sum(),'validation_rmse_change_fitted_lag1_minus_0.8':float(np.sqrt(np.mean(ce**2))-np.sqrt(np.mean(be**2))),'validation_mae_change_fitted_lag1_minus_0.8':float(np.mean(abs(ce))-np.mean(abs(be)))})
b=pd.DataFrame(boot);boot_summary={col:{'p2_5':float(b[col].quantile(.025)),'median':float(b[col].median()),'p97_5':float(b[col].quantile(.975))} for col in b}
# Separate US compensation exercise, preserving different sector/pay definitions.
us=PANEL[PANEL.code=='USA'].copy();us['wage_producer_growth']=us.bls_compensation_producer_growth;us['productivity_growth_lag1']=us.bls_productivity_growth_lag1;us['productivity_growth_lag2']=us.bls_productivity_growth_lag2
ut=us[us.year.between(1998,2018)].dropna(subset=REQUIRED);uv=us[us.year.between(2019,2023)].dropna(subset=REQUIRED)
ux=ut.productivity_growth_lag1.to_numpy();uy=ut.wage_producer_growth.to_numpy();ub=float(ux@uy/(ux@ux));usres={'definition':'BLS nonfarm-business all-worker hourly compensation including benefits and imputed proprietors, deflated by its own output price deflator. AUXILIARY ONLY; not gross employee wages and not the whole economy.','coefficient_lag1_through_origin':ub,'train_n':len(ut),'validation_n':len(uv),'scores':{n:metric(uv,bb*uv.productivity_growth_lag1.to_numpy()) for n,bb in [('0.8',.8),('US_fitted',ub),('EU_fitted',float(b1[0]))]}}
# PWT TFP×HC is only a technology/capacity proxy; compare on the identical EU rows.
pwtreq=['wage_producer_growth','pwt_tfp_hc_growth_lag1','pwt_tfp_hc_growth_lag2'];pt=TRAIN.dropna(subset=pwtreq);pv=VALID.dropna(subset=pwtreq)
pf,pb=fit_ols(pt,['pwt_tfp_hc_growth_lag1'])
ps={'definition':'PWT rtfpna × hc national productivity-capacity proxy. Not a measurement of model firm technology or a causal technological shock.','fit':pf,'scores':{n:metric(pv,bb*pv.pwt_tfp_hc_growth_lag1.to_numpy()) for n,bb in [('0.8',.8),('fitted',float(pb[0]))]}}
# Wage concept / deflator sensitivity, same holdout and predictor information.
sens=[]
for target in ['compensation_producer_growth','wage_consumer_growth']:
 tr=TRAIN.dropna(subset=[target]);va=VALID.dropna(subset=[target]);xx=tr.productivity_growth_lag1.to_numpy();yy=tr[target].to_numpy();beta=float(xx@yy/(xx@xx));targetdf=va.copy();targetdf['wage_producer_growth']=va[target]
 sens.append({'target':target,'coefficient_lag1':beta,'scores':{n:metric(targetdf,bb*va.productivity_growth_lag1.to_numpy()) for n,bb in [('0.8',.8),('fitted',beta)]}})
# Excluding provisional input windows is a diagnostic subset, not a re-fit.
va=VALID[~VALID.provisional_in_wage_or_predictors]
sens.append({'target':'gross producer wage; exclude provisional inputs','n':len(va),'scores':{n:metric(va,mod(va)) for n,mod in models.items()}})
# EU aggregate is a separate descriptive check.
eu=PANEL[(PANEL.code=='EU27')&PANEL.year.between(2019,2023)].dropna(subset=REQUIRED)
eus={'definition':'EU27 aggregate held out of pooled national training and scoring.','scores':{n:metric(eu,mod(eu)) for n,mod in models.items() if n!='country_mean_train_growth'}}
result={'status':'Research candidate only; no engine or input edits. Do not replace model wageAdjustment with these measured-productivity associations.','split':{'train':[1998,2018],'validation':[2019,2023],'later_diagnostic':[2024,2025],'no_overlap':'EU27 excluded from all national pooled estimation and metrics','no_interpolation':True,'break_and_definition_rules':'Exclude growth into a break-flag year and definition-differs endpoints, including corresponding lagged productivity intervals. Estimated/provisional retained and disclosed.'},'fit_lag1':f1,'fit_lag12':f2,'fit_lag12_nonnegative_sum_le1':{'coefficients':b2c.tolist(),'sum':float(b2c.sum()),'optimizer_success':bool(opt.success)},'bootstrap_country_2000':boot_summary,'bootstrap_limit':'Country resampling retains within-country time paths but does not include common calendar-shock sampling uncertainty; 2019–2023 is only five years. Two-way country/year clustered coefficient intervals also supplied. These are associations, not causal elasticities.','scores':metrics,'US_auxiliary':usres,'PWT_proxy_sensitivity':ps,'other_sensitivities':sens,'EU27_separate':eus,'information_set':'Predictors use annual growth in t−1 or t−2 only. The target is realised producer-deflated annual hourly gross wage growth in t. All observations are revised vintages retrieved in Dec2026, so this is a temporal holdout, NOT an as-of-2018 information-set forecast. Annual release-calendar availability is not simulated. GDP/hour is not the engine technology×human-capital capacity driver.','baseline_comparison_limit':'The 0.8 measured-labour-productivity comparator is a benchmark, not an engine backtest. The engine already uses last completed technology.'}
(ROOT/'estimation_results.json').write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
# Re-save explicit eligibility fields for reproducibility of masks.
PANEL.to_csv(ROOT/'annual_panel_with_eligibility.csv',index=False,float_format='%.12g')
print('Lag1',json.dumps(f1));print('Lag12',json.dumps(f2));print('Constrained lag12',b2c.tolist())
print(pd.DataFrame(metrics).to_string(index=False));print('US',json.dumps(usres));print('PWTproxy',json.dumps(ps));print('bootstrap',json.dumps(boot_summary))
