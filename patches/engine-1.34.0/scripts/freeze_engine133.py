"""Preserve the exact pre-candidate runtime and profiles for controlled review."""
from pathlib import Path
import json,shutil,sys,hashlib
root=Path(sys.argv[1]).resolve();out=root/'research/frozen_engine_v1_33'
out.mkdir(parents=True,exist_ok=True)
manifest={}
for p in (root/'dist').glob('*.mjs'):
 shutil.copyfile(p,out/p.name);manifest[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
shutil.copyfile(root/'dist/data/profiles.json',out/'profiles.json')
manifest['profiles.json']=hashlib.sha256((out/'profiles.json').read_bytes()).hexdigest()
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Frozen engine 1.33:',len(manifest)-1,'modules, source-matched profiles.')
