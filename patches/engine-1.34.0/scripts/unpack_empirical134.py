"""Expand only the explicitly listed, hash-verified empirical research fixtures."""
from pathlib import Path
import gzip, hashlib, json

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root/'research/empirical134/archive_manifest.json').read_text())
expanded = verified = preserved = 0
for entry in manifest['files']:
    target = (root/entry['path']).resolve()
    source = (root/entry['archive']).resolve()
    assert root in target.parents and root in source.parents, 'Path outside source tree'
    if target.exists():
        if hashlib.sha256(target.read_bytes()).hexdigest() == entry['sha256']:
            verified += 1
        else:
            # Preserve authored edits and newer generated reports.
            preserved += 1
        continue
    raw = gzip.decompress(source.read_bytes())
    assert hashlib.sha256(raw).hexdigest() == entry['sha256'], entry['path']
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(raw)
    expanded += 1
print('Empirical134 fixtures:', {'expanded': expanded, 'verified': verified, 'preservedChanged': preserved})
