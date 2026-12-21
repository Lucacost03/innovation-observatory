"""Apply only the empirical corrections selected by the recorded regression gates."""
from pathlib import Path
import json,sys,subprocess
root=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
def rep(s,a,b):
 assert a in s,'Source mismatch: '+a[:90]
 return s.replace(a,b)
def edit(name,fn):
 p=root/name;p.write_text(fn(p.read_text()))
trial=(root/'research/frozen_engine_v1_33/engine.mjs').read_text().replace("from './","from '../../dist/")
trial=rep(trial,'const ew=iw;','const ew=Number.isFinite(raw.initialEarningsGini)&&raw.initialEarningsGini>=0?giniWeights(incomeRanks,raw.initialEarningsGini):iw;')
(root/'research/empirical134/trial-engine.mjs').write_text(trial)
def parameters(s):
 s=rep(s,"MODEL_VERSION='1.33.0'","MODEL_VERSION='1.34.0'")
 needle="P('initialHousingGDP'"
 i=s.index(needle)
 return s[:i]+"P('initialHousingConcentration','Opening housing concentration proxy','Housing',1,0,3,.01,'exponent','Conditional opening distributional proxy fitted jointly to source household tenure and net-wealth Gini where attainable. It is not an observed housing-financial-wealth copula. One preserves the earlier allocation. Gross housing and mortgage stocks are unchanged.','r'),\n"+s[i:]
edit('dist/parameters.mjs',parameters)
def society(s):
 s=rep(s,'totalWeight=sum(owners.map(h=>h.ownership));','totalWeight=sum(owners.map(h=>Math.pow(h.ownership,p.initialHousingConcentration??1)));')
 return rep(s,'h.housing=base+extra*h.ownership/totalWeight','h.housing=base+extra*Math.pow(h.ownership,p.initialHousingConcentration??1)/totalWeight')
edit('dist/society.mjs',society)
def configuration(s):
 # Both migrations and pre-existing custom inputs must remain recognisable.
 s=s.replace("'1.32.0'","'1.32.0','1.33.0'")
 needle=' const preset=profile.params,prior=profile.macroCalibrationPrior??{},out={...raw};'
 addition="""
 if(version!==MODEL_VERSION)for(const [key,old]of Object.entries(profile.revision134PriorDefaults??{})){
  if(Number.isFinite(raw[key])&&Math.abs(raw[key]-old)<1e-8&&!paths.some(p=>p.key===key))out[key]=preset[key];
 }
 if(raw.initialHousingConcentration==null)out.initialHousingConcentration=preset.initialHousingConcentration??1;
"""
 return rep(s,needle,needle+addition)
edit('dist/configuration.mjs',configuration)
def app(s):
 s="import {empiricalReviewHTML} from './empirical-review-view.mjs';\n"+s
 a=s.index('function renderEvidence()');b=s.index('function renderGuide()',a);block=s[a:b];i=block.rfind('}')
 block=block[:i]+" $('#evidence-view .content-panel')?.insertAdjacentHTML('beforeend',empiricalReviewHTML(p.code));\n"+block[i:]
 s=s[:a]+block+s[b:]
 old="$('#migration-note').textContent='Updated to engine '"
 i=s.index(old);j=s.index(';}',i)
 s=s[:i]+"$('#migration-note').textContent='Updated to engine '+MODEL_VERSION+'. Source household tenure and the opening wealth distribution are updated together only where their calibration and regression checks pass. A dated credit-rate estimate is used only where eligible. Rejected candidates and all outcome errors remain in Data and validation. Authored controls, reference settings and event schedules are preserved; unedited source defaults refresh. Simulations still require an explicit run.'"+s[j:]
 return s
edit('dist/app.mjs',app)
def household_note(s):
 s=rep(s,'The dotted gold lines show source references, not fitted net-wealth or future targets.','The dotted gold lines show source references. The empirical review identifies countries where opening housing concentration is calibrated jointly to household tenure and survey net wealth. Future inequality is not fitted to these lines.')
 return rep(s,'Net-wealth inequality adds dwelling values and subtracts mortgages; it is not fitted to the broader survey net-wealth Gini. Household ranks are synthetic.','Net wealth adds dwelling values and subtracts mortgages. In the countries identified by the empirical review, its opening distribution is calibrated jointly to survey tenure and net wealth. Survey coverage and synthetic household ranks remain proxies.')
edit('dist/household-view.mjs',household_note)
edit('dist/revision131-view.mjs',lambda s:rep(s,'CURRENT MODEL · ENGINE 1.31','RETAINED COMPONENT STUDY · ENGINE 1.31'))
profilesPath=root/'dist/data/profiles.json';profiles=json.loads(profilesPath.read_text());patch=json.loads((root/'research/empirical134/accepted_parameter_patch.json').read_text())
sourceDefaults=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import{DEFAULTS}from'./research/frozen_engine_v1_33/parameters.mjs';process.stdout.write(JSON.stringify(DEFAULTS));"],cwd=root,text=True))
tenure=json.loads((root/'research/empirical134/hfcs_tenure_candidate.json').read_text())
for p in profiles:
 changes=patch.get(p['code'],{});p['revision134PriorDefaults']={k:p['params'].get(k,sourceDefaults.get(k,1 if k=='initialHousingConcentration' else None)) for k in changes};p['params'].update(changes);p['modelVersion']='1.34.0'
 for key,value in changes.items():
  isCredit=key=='loanRatePassThrough'
  p['provenance'][key]={'status':'proxy','dataset':'ECB outstanding NFC rates and historical policy instrument' if isCredit else 'HFCS household tenure and opening net-wealth calibration','year':2018 if isCredit else 2023,'url':'https://data.ecb.europa.eu/data/datasets/MIR' if isCredit else 'https://www.ecb.europa.eu/stats/ecb_surveys/hfcs/html/index.en.html','parameterValue':value,'note':('Pre-2019 through-origin annual stock-rate change association;2019–2023 temporal check. Source composition and financing spreads prevent causal interpretation. Opening rate/spread preserved; no estimate copied to other countries.' if isCredit else 'Source household shares replace a people-to-household count mapping only as a joint source-fit candidate with the opening net-wealth distribution. Housing allocation concentration is a conditional proxy; correlations, survey scope and source dates remain limitations. All aggregate housing, mortgage and financial stocks are preserved. Unattainable or harmful candidates are retained only in the research evidence.'),'benchmark':'empirical134_review.json','flags':[]}
profilesPath.write_text(json.dumps(profiles,indent=2)+'\n')
package=root/'package.json';p=json.loads(package.read_text());p['version']='1.34.0';p['scripts']['pretest']='python3 scripts/unpack_source_fixtures.py && python3 scripts/unpack_empirical134.py';p['scripts']['test:empirical']='node tests/empirical-validation.mjs && node tests/empirical134.mjs';package.write_text(json.dumps(p,indent=2)+'\n')
def packaging(s):
 s=rep(s,"(data / 'VALIDATION_REPORT.md').write_text(text)","text = (root/'research/empirical134/README.md').read_text()+'\\n\\n## Earlier releases and component studies\\n\\n'+text\n(data / 'VALIDATION_REPORT.md').write_text(text)")
 s=rep(s,"compressed_fixtures=set(json.loads((root/'research/archived_fixtures_manifest.json').read_text()))","compressed_fixtures=set(json.loads((root/'research/archived_fixtures_manifest.json').read_text()))\nempirical_archives=json.loads((root/'research/empirical134/archive_manifest.json').read_text())['files']\ncompressed_fixtures.update(x['archive'] for x in empirical_archives if x['path'] in compressed_fixtures)\ncompressed_fixtures.update(x['path'] for x in empirical_archives)")
 return rep(s,"and p.suffix not in ['.pyc', '.gz'] and '__pycache__' not in p.parts]","and p.suffix != '.pyc' and (p.suffix != '.gz' or root/'research/empirical134' in p.parents) and '__pycache__' not in p.parts]")
edit('scripts/package_source.py',packaging)
edit('scripts/bundle_source_fixtures.py',lambda s:rep(s,'files=sorted(set(files))',"files.extend(p for p in (R/'research').rglob('*') if p.is_file() and p.suffix in ['.json','.html','.csv','.txt'] and p != R/'research/archived_fixtures_manifest.json')\nfiles=sorted(set(files))"))
readme=root/'README.md';readme.write_text('Engine1.34 empirical review: see `research/empirical134/README.md`. Before running the unpacked source, run `python3 scripts/unpack_source_fixtures.py` and `python3 scripts/unpack_empirical134.py`. The empirical review documents accepted and rejected candidates, source coverage, retrospective diagnostics and remaining forecast failures.\n\n'+readme.read_text())
print('Applied selected empirical1.34 corrections:',len(patch),'presets. No new Essential controls or page sections.')
