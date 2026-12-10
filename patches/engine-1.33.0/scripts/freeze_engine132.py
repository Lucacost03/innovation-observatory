"""Preserve the exact 1.32 engine and inputs before the new release."""
from pathlib import Path
import hashlib,json,re,shutil,sys
source=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
destination=source/'research/frozen_engine_v1_32'
if destination.exists():
 m=json.loads((destination/'manifest.json').read_text())
 for name,digest in m['files'].items():assert hashlib.sha256((destination/name).read_bytes()).hexdigest()==digest,name
 print('Verified retained engine 1.32.')
else:
 assert "MODEL_VERSION='1.32.0'" in (source/'dist/parameters.mjs').read_text()
 destination.mkdir(parents=True)
 pending,seen=['engine.mjs','parameters.mjs','configuration.mjs'],set()
 while pending:
  name=pending.pop()
  if name in seen:continue
  seen.add(name);path=source/'dist'/name;shutil.copy2(path,destination/name)
  pending.extend(re.findall(r"(?:from\s*|import\s*)['\"]\./([^'\"]+\.mjs)['\"]",path.read_text()))
 shutil.copy2(source/'dist/data/profiles.json',destination/'profiles.json')
 m={'version':'1.32.0','originCommit':'c790008a4c0048207ac8c34e46e7bfbecd7d1ab7','scope':'Exact prior engine, configuration and original source inputs.','files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(destination.glob('*')) if p.name!='manifest.json'}}
 (destination/'manifest.json').write_text(json.dumps(m,indent=2)+'\n')
 print('Frozen engine 1.32 with',len(seen),'modules.')
