"""Preserve engine 1.31 with aggregate reporting before frontier-path correction."""
from pathlib import Path
import hashlib,json,re,shutil,sys
source=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
target=Path(sys.argv[2]).resolve() if len(sys.argv)>2 else source
destination=target/'research/frozen_engine_v1_31_reporting'
if destination.exists():
 manifest=json.loads((destination/'manifest.json').read_text())
 for name,digest in manifest['files'].items():assert hashlib.sha256((destination/name).read_bytes()).hexdigest()==digest,name
 print('Verified retained reporting engine 1.31.')
else:
 assert "MODEL_VERSION='1.31.0'" in (source/'dist/parameters.mjs').read_text()
 assert 'aggregateProductivity' in (source/'dist/engine.mjs').read_text()
 destination.mkdir(parents=True)
 pending,seen=['engine.mjs','parameters.mjs'],set()
 while pending:
  name=pending.pop()
  if name in seen:continue
  seen.add(name);path=source/'dist'/name;shutil.copy2(path,destination/name)
  pending.extend(re.findall(r"(?:from\s*|import\s*)['\"]\./([^'\"]+\.mjs)['\"]",path.read_text()))
 shutil.copy2(source/'dist/data/profiles.json',destination/'profiles.json')
 manifest={'version':'1.31.0','originCommit':'50b8b751c292acedc367b0906d56f9e8de0fff86','scope':'Economic engine with aggregate reporting before shared-frontier path correction.','files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(destination.glob('*')) if p.name!='manifest.json'}}
 (destination/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
 print('Frozen reporting engine 1.31 with',len(seen),'modules.')
