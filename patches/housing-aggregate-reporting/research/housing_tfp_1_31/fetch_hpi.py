import urllib.request,json,hashlib,datetime,xml.etree.ElementTree as ET,sys
from pathlib import Path
root=Path(__file__).parent
refresh='--refresh' in sys.argv
url='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hpi_a?lang=en&purchase=TOTAL&unit=I15_A_AVG&time=2023&time=2024&time=2025'
bis='https://stats.bis.org/api/v1/data/WS_SPP/Q.US+CN+GR.N.628?startPeriod=2023&endPeriod=2025'
def source(path,url):
 if path.exists() and not refresh:return path.read_bytes()
 raw=urllib.request.urlopen(url,timeout=35).read();path.write_bytes(raw);return raw
raw=source(root/'eurostat_hpi_2023_25.json',url);data=json.loads(raw)
profiles=json.loads((root/'../../dist/data/profiles.json').read_text())
def value(geo,year):
 codes={'freq':'A','purchase':'TOTAL','unit':'I15_A_AVG','geo':geo,'time':str(year)};index=0
 for k,size in zip(data['id'],data['size']):
  pos=data['dimension'][k]['category']['index'].get(codes[k])
  if pos is None:return None
  index=index*size+pos
 return data.get('value',{}).get(str(index))
obs={p['code']:{str(y):value(p.get('geo'),y) for y in [2023,2024,2025]} for p in profiles if p['code'] not in ['USA','CHN']}
bisRaw=source(root/'bis_hpi_2023_25.xml',bis)
for series in ET.fromstring(bisRaw).iter():
 if series.tag.split('}')[-1]!='Series':continue
 code={'US':'USA','CN':'CHN','GR':'GRC'}[series.attrib['REF_AREA']];byyear={str(y):[] for y in [2023,2024,2025]}
 for o in series:
  y=o.attrib.get('TIME_PERIOD','')[:4]
  if y in byyear and o.attrib.get('OBS_VALUE') is not None:byyear[y].append(float(o.attrib['OBS_VALUE']))
 obs[code]={y:sum(v)/4 if len(v)==4 else None for y,v in byyear.items()}
report={'rebuiltAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sourceVintage':'Downloaded2December2026; cached frozen responses used unless --refresh is explicit.','sourceURL':url,'sha256':hashlib.sha256(raw).hexdigest(),'unit':'Annual average nominal HPI; Eurostat2015=100 or BIS2010=100; each rebased to2023 for scoring. Official definitions include land; model covers structures only.','observations':obs,'bisSource':{'url':bis,'sha256':hashlib.sha256(bisRaw).hexdigest(),'aggregation':'Arithmetic annual mean; four quarterly observations required. Different national coverage; CPI-deflated series not used.'}}
(root/'hpi_observations.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'coverage':len(obs),'full2023to2025':sum(all(v[y] is not None for y in ['2023','2024','2025']) for v in obs.values()),'refresh':refresh}))
