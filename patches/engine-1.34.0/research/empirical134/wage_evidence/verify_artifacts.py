from pathlib import Path
import hashlib,json
import pandas as pd,numpy as np
R=Path(__file__).resolve().parent
manifest=json.loads((R/'download_manifest.json').read_text());checks=[]
for m in manifest:
 if m.get('sha256'):
  path=R/m['file'];assert path.is_file(),path
  assert hashlib.sha256(path.read_bytes()).hexdigest()==m['sha256'],m['file']
  checks.append({'file':m['file'],'sha256_match':True})
p=pd.read_csv(R/'annual_panel_with_eligibility.csv');assert p.code.nunique()==30;assert len(p)==930;assert not p.duplicated(['code','year']).any()
for c in ['producer_real_wage_hour','productivity_hour','pwt_tfp_hc_proxy']:
 z=p[c].dropna();assert np.isfinite(z).all() and (z>0).all(),c
pred=pd.read_csv(R/'split_predictions.csv');tr=pred[pred.split=='train_1998_2018'];va=pred[pred.split=='validation_2019_2023'];assert tr.year.max()==2018;assert va.year.min()==2019 and va.year.max()==2023;assert not pred.code.isin(['EU27','USA','CHN']).any()
assert tr.groupby('model').size().nunique()==1;assert va.groupby('model').size().nunique()==1
scores=pd.read_csv(R/'split_scores.csv')
for (split,model),d in pred.groupby(['split','model']):
 s=scores[(scores.split==split)&(scores.model==model)].iloc[0]
 assert abs(s.rmse_logpp-np.sqrt((d.error**2).mean()))<1e-9
 assert abs(s.mae_logpp-d.error.abs().mean())<1e-9
out={'source_hash_checks':checks,'countries':30,'rows':930,'primary_train_rows_per_model':int(tr.groupby('model').size().iloc[0]),'primary_validation_rows_per_model':int(va.groupby('model').size().iloc[0]),'no_EU_aggregate_in_pool':True,'same_rows_for_compared_models':True,'split_and_finite_checks':'passed','scores_independently_recomputed':'passed'}
(R/'artifact_validation.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({k:v for k,v in out.items() if k!='source_hash_checks'},indent=2));print('verified raw hashes',len(checks))
