"""Derive a disclosed lognormal hourly-pay dispersion proxy from SES2022.

No model source is edited. The implied Gini is not an observed wage Gini.
"""
import csv
import gzip
import hashlib
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

SOURCE = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent/'sources/earnings_hourly_matched.gz').resolve()
ROOT = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parents[2]).resolve()
OUT = Path(sys.argv[3] if len(sys.argv) > 3 else Path(__file__).parent).resolve()
compressed = SOURCE.read_bytes()
uncompressed = gzip.decompress(compressed)
dataset = json.loads(uncompressed)
profiles = json.loads((ROOT / 'dist/data/profiles.json').read_text())
selection = dict(freq='A', nace_r2='B-S_X_O', isco08='TOTAL', worktime='TOTAL', age='TOTAL', sex='T', time='2022')
indicators = ['D1_E_EUR', 'MED_E_EUR', 'D9_E_EUR']
z90 = 1.2815515655446004


def read_observation(s):
    position = 0
    for dim, size in zip(dataset['id'], dataset['size']):
        index = dataset['dimension'][dim]['category']['index']
        if s[dim] not in index:
            return dict(selection=s, value=None, flag=None, flatIndex=None)
        offset = index[s[dim]] if isinstance(index, dict) else index.index(s[dim])
        position = position * size + offset
    raw_values = dataset['value']
    flags = dataset.get('status', {})
    value = raw_values.get(str(position)) if isinstance(raw_values, dict) else raw_values[position]
    flag = flags.get(str(position), '') if isinstance(flags, dict) else flags[position]
    return dict(selection=s, value=value, flag=flag, flatIndex=position)


countries = []
patch = {}
observations = []
for p in profiles:
    records = [read_observation({**selection, 'geo': p['geo'], 'indic_se': indicator}) for indicator in indicators]
    observations += [{'country': p['code'], **r} for r in records]
    d1, median, d9 = [r['value'] for r in records]
    row = dict(code=p['code'], geo=p['geo'], name=p['name'], sourceYear=2022, baselineDisposableIncomeGini=p['params']['initialIncomeGini'], observedD1HourlyEUR=d1, observedMedianHourlyEUR=median, observedD9HourlyEUR=d9,
               flags=dict(zip(indicators, [r['flag'] for r in records])), observations=records)
    if all(isinstance(v, (int, float)) and v > 0 for v in [d1, median, d9]) and d1 <= median <= d9:
        sigma = math.log(d9 / d1) / (2 * z90)
        implied_gini = math.erf(sigma / 2)
        row.update(status='derived proxy', sigmaLogHourlyEarnings=sigma, impliedLognormalEarningsGini=implied_gini,
                   observedD9D1Ratio=d9 / d1, sigmaFromD1AndMedian=math.log(median / d1) / z90,
                   sigmaFromMedianAndD9=math.log(d9 / median) / z90,
                   lognormalPredictedMedianGivenDecilesEUR=math.sqrt(d1 * d9),
                   observedMedianToLognormalPredictedRatio=median / math.sqrt(d1 * d9),
                   logMedianAsymmetry=math.log(median / math.sqrt(d1 * d9)))
        patch[p['code']] = {'initialEarningsGini': implied_gini}
    else:
        row.update(status='unavailable', reason='No usable source quantile triplet for this preset. Retain the current earnings mapping as a labelled fallback; do not impute another country.')
    countries.append(row)

query = [('lang', 'en'), *selection.items(), *[('indic_se', i) for i in indicators]]
url = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/earn_ses_hourly?' + urlencode(query)
metadata = {
    'createdAt': datetime.now(timezone.utc).isoformat(),
    'sourceFile': str(SOURCE), 'compressedBytes': len(compressed), 'compressedSha256': hashlib.sha256(compressed).hexdigest(),
    'uncompressedSha256': hashlib.sha256(uncompressed).hexdigest(),
    'dataset': dataset['label'], 'datasetCode': dataset.get('extension', {}).get('id'), 'source': dataset.get('source'), 'updated': dataset.get('updated'),
    'selectionURL': url,
    'retrievalNote': 'Official frozen dataset was supplied by the parent task. Its file hash is recorded; no earnings entry was present in the parent source manifest at extraction time, so that entry must be added by the retrieving task before release.',
    'methodologyURL': 'https://ec.europa.eu/eurostat/cache/metadata/en/earn_ses_main_esms.htm',
    'selection': selection, 'indicators': indicators, 'quantileZ90': z90,
    'formula': 'sigma = ln(D9 / D1) / (2 * PhiInverse(0.9)); impliedLognormalEarningsGini = 2 * Phi(sigma / sqrt(2)) - 1 = erf(sigma / 2). The observed median is reported as a log-symmetry diagnostic, not used to fit sigma.',
    'implementation': 'Retain initialIncomeGini for the opening disposable-income distribution. Derive a separate hidden read-only initialEarningsGini for persistent hourly-pay ranks only. When the SES triplet is missing, retain the previous mapping with explicit missingness. The existing wage-floor preparation already preserves the rank target after the opening floor under equal sample weights; actual payroll inequality also depends on employment and hours.',
    'limitations': [
        'The source measures gross hourly employee earnings, before employee tax and social contributions, rather than total household income or disposable income.',
        'SES population covers enterprises with at least 10 employees, NACE B–S excluding O. Small enterprises, agriculture, public administration and self-employed income are outside this selection.',
        'The published reference month is generally October, with justified country exceptions. Hourly gross earnings equal reference-month gross remuneration divided by hours paid.',
        'The 2022 cross-section is carried to the 2023 opening economy. No observed 2023 distribution or forecast is implied.',
        'Two deciles identify a lognormal spread conditional on that distributional assumption. They do not identify the tails, a true population Gini, an individual wage process, or wage persistence.',
        'A lognormal shape implies median sqrt(D1*D9); discrepancies with the observed median are retained and indicate source shape asymmetry.',
        'The model represents household groups as pay-rank recipients. Mapping an employee distribution to these groups remains a proxy.',
        'Observed D9/D1, the implied target Gini, latent wage ranks before the floor, floored ranks and actual funded payroll are different measurements.',
        'No income–wealth copula or joint housing–mortgage–pay distribution can be inferred from these marginal quantiles.',
        'No future macro outcome is used in this extraction. Run separate multi-outcome macro, distribution and accounting gates before release.'
    ]}
report = {**metadata, 'availablePresets': len(patch), 'missingPresetCodes': [c['code'] for c in countries if c['status'] == 'unavailable'], 'countries': countries}
for filename, obj in [('earnings_rank_candidate.json', report), ('earnings_rank_parameter_patch.json', patch), ('earnings_source_observations.json', {'metadata': metadata, 'observations': observations})]:
    (OUT / filename).write_text(json.dumps(obj, indent=2, ensure_ascii=False, allow_nan=False) + '\n')
columns = ['code', 'geo', 'status', 'sourceYear', 'baselineDisposableIncomeGini', 'observedD1HourlyEUR', 'observedMedianHourlyEUR', 'observedD9HourlyEUR', 'observedD9D1Ratio', 'sigmaLogHourlyEarnings', 'impliedLognormalEarningsGini', 'sigmaFromD1AndMedian', 'sigmaFromMedianAndD9', 'observedMedianToLognormalPredictedRatio', 'logMedianAsymmetry']
with (OUT / 'earnings_rank_country_values.csv').open('w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=columns)
    writer.writeheader()
    writer.writerows({k: c.get(k) for k in columns} for c in countries)
print(json.dumps({'availablePresets': len(patch), 'missingPresetCodes': report['missingPresetCodes'], 'giniRange': [min(p['initialEarningsGini'] for p in patch.values()), max(p['initialEarningsGini'] for p in patch.values())], 'compressedSha256': metadata['compressedSha256']}, indent=2))
