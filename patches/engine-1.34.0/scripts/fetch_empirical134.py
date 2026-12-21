"""Freeze primary-source responses; no model writeback or unverified imputation."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import gzip, hashlib, json, urllib.request

root=Path(__file__).resolve().parents[1]
out=root/'research/empirical134/sources';out.mkdir(parents=True,exist_ok=True)
previous={x['name']:x for x in json.loads((out/'manifest.json').read_text())} if (out/'manifest.json').exists() else {}
estat='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'
urls={
 'gdp_volume':estat+'nama_10_gdp?lang=en&freq=A&unit=CLV_PCH_PRE&na_item=B1GQ&sinceTimePeriod=2010&untilTimePeriod=2025',
 'investment_volume':estat+'nama_10_gdp?lang=en&freq=A&unit=CLV_PCH_PRE&na_item=P51G&sinceTimePeriod=2010&untilTimePeriod=2025',
 'employment_15_64':estat+'lfsi_emp_a?lang=en&freq=A&sex=T&age=Y15-64&unit=PC_POP&indic_em=EMP_LFS&indic_em=ACT&sinceTimePeriod=2010&untilTimePeriod=2025',
 'unemployment_15_64':estat+'une_rt_a?lang=en&freq=A&sex=T&age=Y15-64&unit=PC_ACT&sinceTimePeriod=2010&untilTimePeriod=2025',
 'consumer_inflation':estat+'prc_hicp_aind?lang=en&freq=A&unit=RCH_A_AVG&coicop=CP00&sinceTimePeriod=2010&untilTimePeriod=2025',
 'corporate_stock_rates':'https://data-api.ecb.europa.eu/service/data/MIR/M.AT+BE+HR+CY+EE+FI+FR+DE+GR+IE+IT+LV+LT+LU+MT+NL+PT+SK+SI+ES+U2.B.A20.A.R.A.2240.EUR.O?startPeriod=2003-01&endPeriod=2023-12&format=csvdata',
 'policy_deposit_rate':'https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?startPeriod=2003-01-01&endPeriod=2023-12-31&format=csvdata'
}
def get(item):
 name,url=item;dest=out/(name+'.gz');raw=None
 if dest.exists():
  raw=gzip.decompress(dest.read_bytes());old=previous.get(name,{})
  digest=hashlib.sha256(raw).hexdigest()
  if old.get('sha256'):assert old['sha256']==digest,'Cached source hash changed: '+name
  return {**old,'name':name,'url':old.get('url',url),'path':str(dest.relative_to(root)),'sha256':digest,'bytes':len(raw),'cacheVerifiedAt':datetime.now(timezone.utc).isoformat(),'status':old.get('status','cached verified response; original retrieval date unavailable')}
 else:
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'InnovationObservatory/1.34 empirical source audit','Accept':'application/json,text/csv'}),timeout=55) as r:raw=r.read()
  if raw.lstrip().startswith(b'<'):raise ValueError('HTML instead of a statistical dataset')
  if 'eurostat' in url:
   obj=json.loads(raw);assert obj.get('class')=='dataset' and obj.get('value'),'Empty/non-dataset source'
  dest.write_bytes(gzip.compress(raw,mtime=0))
 return {'name':name,'url':url,'path':str(dest.relative_to(root)),'sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw),'retrievedAt':datetime.now(timezone.utc).isoformat(),'status':'verified response; definitions must still be matched'}
results=[]
with ThreadPoolExecutor(max_workers=5) as pool:
 futures={pool.submit(get,x):x for x in urls.items()}
 for f in as_completed(futures):
  name,url=futures[f]
  try:entry=f.result();print('Frozen',name,entry['bytes'],flush=True)
  except Exception as e:entry={'name':name,'url':url,'status':'unavailable','error':str(e)};print('Unavailable',name,str(e),flush=True)
  results.append(entry)
merged={**previous,**{x['name']:x for x in results}}
(out/'manifest.json').write_text(json.dumps(sorted(merged.values(),key=lambda x:x['name']),indent=2)+'\n')
