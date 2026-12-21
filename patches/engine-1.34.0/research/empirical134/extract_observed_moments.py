"""Extract frozen official moments without modifying the model repository.

Usage: python3 extract_observed_moments.py [source_root] [output_directory]
Requires openpyxl. Missing and suppressed source values stay missing.
"""
from __future__ import annotations

import csv
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import openpyxl
from openpyxl.utils import get_column_letter

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]).resolve()
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).parent).resolve()
SOURCE = ROOT / 'research/source_snapshots'
HFCS = 'HFCS_Statistical_Tables_Wave_2023_October_2026.xlsx'
TABLES = ['A1', 'A2', 'B1', 'B3', 'B4', 'B5', 'C1', 'C3', 'C4', 'D4', 'E1', 'E2', 'E4', 'E5', 'E6', 'F1', 'F4', 'F5', 'F6', 'F7', 'I1', 'I2', 'I3', 'J3', 'J4', 'X1']
BIN_WIDTHS = [.2, .2, .2, .2, .1, .1]
BIN_LABELS = ['Bottom 20%', '20-40%', '40-60%', '60-80%', '80-90%', '90-100%']


def write_json(name, data):
    (OUT / name).write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + '\n')


def numeric(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def standard_error(value):
    if isinstance(value, str) and value.startswith('(') and value.endswith(')'):
        return numeric(value[1:-1])
    return None


def extract_jsonstat(obj):
    values = obj['value']
    entries = values.items() if isinstance(values, dict) else enumerate(values)
    dimensions = obj['id']
    size = obj['size']
    code_lists = []
    for dim in dimensions:
        index = obj['dimension'][dim]['category']['index']
        code_lists.append([k for k, _ in sorted(index.items(), key=lambda x: x[1])] if isinstance(index, dict) else index)
    flags = obj.get('status', {})
    result = []
    for raw_index, value in entries:
        if value is None:
            continue
        remaining = int(raw_index)
        offsets = [0] * len(dimensions)
        for i in range(len(dimensions) - 1, -1, -1):
            offsets[i] = remaining % size[i]
            remaining //= size[i]
        row = {dim: code_lists[i][offsets[i]] for i, dim in enumerate(dimensions)}
        row.update(value=value, flag=flags.get(str(raw_index), '') if isinstance(flags, dict) else (flags[int(raw_index)] or ''))
        result.append(row)
    return result


def write_csv(name, rows, columns=None):
    if columns is None:
        columns = list(rows[0]) if rows else []
    with (OUT / name).open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


profiles = json.loads((ROOT / 'dist/data/profiles.json').read_text())
household_benchmarks = json.loads((ROOT / 'dist/data/household_benchmarks.json').read_text())
manifest = json.loads((SOURCE / 'HOUSEHOLD_TRADE_MANIFEST.json').read_text()) + json.loads((ROOT / 'dist/data/official_data_manifest.json').read_text())
source_files = [HFCS, 'business_demography_sizes.json', 'business_demography.json', 'income_gini_reference2023.json']
provenance = []
for filename in source_files:
    file = SOURCE / filename
    raw = file.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    matches = [m for m in manifest if m.get('path', '').endswith('/' + filename)]
    assert matches, filename
    expected_hashes = {m['sha256'] for m in matches if m.get('sha256')}
    assert digest in expected_hashes, (filename, digest, expected_hashes)
    provenance.append({'file': str(file.relative_to(ROOT)), 'bytes': len(raw), 'sha256': digest, 'manifestHashVerified': True, 'manifestEntries': matches})

book = openpyxl.load_workbook(SOURCE / HFCS, read_only=True, data_only=True)
data = {s.title.split(' ')[0]: {'name': s.title, 'rows': list(s.iter_rows(values_only=True))} for s in book if s.title.split(' ')[0] in TABLES}
columns = {key: {country: col for col, country in enumerate(value['rows'][4]) if country} for key, value in data.items()}
hfcs_countries = list(columns['B1'])
national_countries = [x for x in hfcs_countries if x != 'euro area']
assert len(national_countries) == 22
moments = []
for key in TABLES:
    table = data[key]
    rows = table['rows']
    country_columns = columns[key]
    first_country = min(country_columns.values())
    group = None
    for row_index in range(5, len(rows)):
        row = rows[row_index]
        labels = [str(x) for x in row[:first_country] if x is not None]
        if not labels or not any(row[col] is not None for col in country_columns.values()):
            continue
        if row[0] is not None:
            group = str(row[0])
        detail = str(row[1]) if len(row) > 1 and row[1] is not None else ''
        for country, col in country_columns.items():
            raw_value = row[col]
            cell = f'{get_column_letter(col + 1)}{row_index + 1}'
            raw_se = rows[row_index + 1][col] if row_index + 1 < len(rows) else None
            moments.append({'country': country, 'table': key, 'sheet': table['name'], 'group': group or '', 'detail': detail, 'sourceCell': cell, 'value': numeric(raw_value), 'sourceValue': raw_value, 'standardError': standard_error(raw_se), 'sourceSE': raw_se if standard_error(raw_se) is not None else None})
write_csv('hfcs_observed_moments.csv', moments)


def raw(table, row, country):
    return data[table]['rows'][row - 1][columns[table][country]]


def val(table, row, country):
    return numeric(raw(table, row, country))


def cell(table, row, country):
    return f"'{data[table]['name']}'!{get_column_letter(columns[table][country] + 1)}{row}"


references = list(book['Reference periods'].iter_rows(values_only=True))
reference_by_name = {r[0]: dict(zip(['country', 'fieldworkStart', 'fieldworkEnd', 'assetsAndLiabilities', 'income'], r[:5])) for r in references[3:25]}
name_by_geo = {'BE': 'Belgium', 'CZ': 'Czech Republic', 'DE': 'Germany', 'EE': 'Estonia', 'IE': 'Ireland', 'GR': 'Greece', 'ES': 'Spain', 'FR': 'France', 'HR': 'Croatia', 'IT': 'Italy', 'CY': 'Cyprus', 'LV': 'Latvia', 'LT': 'Lithuania', 'LU': 'Luxembourg', 'HU': 'Hungary', 'MT': 'Malta', 'NL': 'Netherlands', 'AT': 'Austria', 'PT': 'Portugal', 'SI': 'Slovenia', 'SK': 'Slovakia', 'FI': 'Finland'}
assert set(name_by_geo) == set(national_countries)
summary = []
for country in hfcs_countries:
    owner_income = [val('B3', row, country) for row in [8, 10, 12, 14, 16, 18]]
    debt_income = [val('E5', row, country) for row in [8, 10, 12, 14, 16, 18]]
    income_means = [val('I2', row, country) for row in [8, 10, 12, 14, 16, 18]]
    mean_income_from_bins = sum(w * m for w, m in zip(BIN_WIDTHS, income_means)) if all(x is not None for x in income_means) else None
    cumulative = 0
    gini_numerator = 0
    if mean_income_from_bins is not None:
        for width, amount in zip(BIN_WIDTHS, income_means):
            gini_numerator += width * amount * (2 * cumulative + width - 1)
            cumulative += width
    s = {'country': country, 'isNationalObservation': country != 'euro area', 'wave': 2023,
         'referencePeriod': reference_by_name.get(name_by_geo.get(country, ''), {'country': 'euro area', 'note': 'Pooled national surveys; not EU27.'}),
         'ownerHouseholdSharePct': val('B1', 8, country), 'ownerHouseholdShareCell': cell('B1', 8, country),
         'mortgagedOwnerHouseholdSharePct': val('X1', 13, country), 'mortgagedOwnerHouseholdShareCell': cell('X1', 13, country),
         'outrightOwnerHouseholdSharePct': val('X1', 12, country), 'renterOtherHouseholdSharePct': val('X1', 14, country),
         'hasHMRMortgageDebtHouseholdSharePct': val('E1', 10, country),
         'hasAnyMortgageDebtHouseholdSharePct': val('E1', 8, country), 'hasAnyDebtHouseholdSharePct': val('E1', 6, country),
         'incomeBins': BIN_LABELS, 'incomeBinPopulationFractions': BIN_WIDTHS,
         'ownerHouseholdSharePctByGrossIncomeBin': owner_income,
         'anyDebtHouseholdSharePctByGrossIncomeBin': debt_income,
         'annualGrossHouseholdIncomeConditionalMeansByGrossIncomeBinThousandEUR': income_means,
         'annualGrossHouseholdIncomeMeanThousandEUR': val('I3', 6, country),
         'annualGrossHouseholdIncomeDecilesThousandEUR': [val('I3', row, country) for row in range(8, 25, 2)],
         'annualGrossHouseholdIncomeMeanByHousingStatusThousandEUR': dict(zip(['ownerOutright', 'ownerWithMortgage', 'renterOther'], [val('I2', row, country) for row in [42, 44, 46]])),
         'netWealthGini': val('J4', 16, country),
         'derivedGrossHouseholdBetweenIncomeBinGiniLowerBound': gini_numerator / mean_income_from_bins if mean_income_from_bins else None,
         'definitionNotes': ['Gross household income sums labor and non-labor income across household members, including pensions, transfers and capital income. It is not employee earnings or equivalised disposable income.', 'Any-debt incidence includes mortgage and non-mortgage debt. It cannot be substituted for mortgage incidence by income.', 'The between-bin Gini treats all households in each published income group as having that group mean; it omits within-bin inequality and is not an official published Gini.', 'Housing status refers to the household main residence. Housing structures, land and other-property loan coverage differ from the model stocks.']}
    s['checks'] = {'ownerIncomeBinWeightedSharePct': sum(w * x for w, x in zip(BIN_WIDTHS, owner_income)) if all(x is not None for x in owner_income) else None,
                   'anyDebtIncomeBinWeightedSharePct': sum(w * x for w, x in zip(BIN_WIDTHS, debt_income)) if all(x is not None for x in debt_income) else None,
                   'incomeMeanFromBinsThousandEUR': mean_income_from_bins,
                   'tenureShareSumPct': sum(val('X1', row, country) for row in [12, 13, 14]),
                   'HMRMortgageShareEqualsTenureShare': val('E1', 10, country) == val('X1', 13, country)}
    summary.append(s)
write_json('hfcs_country_moments.json', {'source': provenance[0], 'countries': summary})

size_data = json.loads((SOURCE / 'business_demography_sizes.json').read_text())
rate_data = json.loads((SOURCE / 'business_demography.json').read_text())
size_rows = extract_jsonstat(size_data)
rate_rows = extract_jsonstat(rate_data)
write_csv('business_size_observations.csv', size_rows)
write_csv('business_birth_death_observations.csv', rate_rows)


def bd_lookup(rows, geo, indicator, size='TOTAL', time='2023'):
    matches = [r for r in rows if r['geo'] == geo and r['indic_sbs'] == indicator and r['sizeclas'] == size and r['time'] == time]
    assert len(matches) <= 1
    return matches[0] if matches else None


business_summary = []
for p in profiles:
    main = {name: bd_lookup(rows, p['geo'], indicator) for name, rows, indicator in [
        ('enterpriseBirthRate2023', rate_rows, 'ENT_BRTHR_PC'),
        ('enterpriseDeathRate2023', rate_rows, 'ENT_DTHR_PC'),
        ('employmentBirthShare2023', size_rows, 'EMP_BRTHR_PC'),
        ('employmentDeathShare2023', size_rows, 'EMP_DTHR_PC'),
        ('activeEnterpriseCount2023', size_rows, 'ENT_NR'),
        ('activeEmploymentCount2023', size_rows, 'EMP_NR')]}
    groups = []
    for size in ['0', '1-4', '5-9', 'GE10']:
        observations = {name: bd_lookup(size_rows, p['geo'], indicator, size) for name, indicator in [('enterpriseCount', 'ENT_NR'), ('personsEmployed', 'EMP_NR'), ('enterpriseDeathRatePct', 'ENT_DTHR_PC')]}
        c, e, d = [observations[k]['value'] if observations[k] else None for k in ['enterpriseCount', 'personsEmployed', 'enterpriseDeathRatePct']]
        groups.append({'sizeClass': size, **{k: v['value'] if v else None for k, v in observations.items()},
                       'meanPersonsEmployedPerEnterprise': e / c if c and e is not None else None, 'observations': observations})
    birth_rate = main['enterpriseBirthRate2023']['value'] if main['enterpriseBirthRate2023'] else None
    birth_emp = main['employmentBirthShare2023']['value'] if main['employmentBirthShare2023'] else None
    business_summary.append({'code': p['code'], 'geo': p['geo'], 'sourceAge': 'TOTAL', 'sourceNACE': 'B-S_X_O_S94',
                             'observations': main, 'sizeClasses': groups,
                             'meanEntrantEmploymentRelativeToActiveMean': birth_emp / birth_rate if birth_rate and birth_emp is not None else None,
                             'currentParameters': {k: p['params'].get(k) for k in ['entryRate', 'exitRate', 'firmSizeDispersion', 'exitSizeSensitivity', 'entrantSize']},
                             'noAgeOrSectorSpecificSurvival': True, 'noInnovationFrequency': True})
write_json('business_country_moments.json', {'sources': provenance[1:3], 'countries': business_summary,
                                           'scope': '27 European national presets plus observed EU27 aggregate. USA and China are explicitly missing. Active employment includes working proprietors, so the zero-employees class can have positive persons employed.',
                                           'limitations': ['Deaths in a size class need not have the same employment as an average active firm in that class. Weighted active-class mean sizes and death rates do not by themselves identify observed employment deaths.', 'Age TOTAL and a single broad NACE business-economy aggregate do not identify firm-age survival, sector-specific hazards, or technology/financial-distress causal effects.']})

coverage = []
tenure_patch = {}
tenure_report = []
for p in profiles:
    geo = 'GR' if p['geo'] == 'EL' else p['geo']
    observed = geo in national_countries
    sizes = [r for r in size_rows if r['geo'] == p['geo']]
    rates = [r for r in rate_rows if r['geo'] == p['geo'] and r['time'] == '2023']
    coverage.append({'code': p['code'], 'name': p['name'], 'geo': p['geo'], 'nationalHFCSPresent': observed,
                     'HFCSSourceCountryInCurrentWealthBenchmark': household_benchmarks.get(p['code'], {}).get('wealthSourceCountry'),
                     'currentWealthBenchmarkFallback': household_benchmarks.get(p['code'], {}).get('wealthFallback'),
                     'initialIncomeGini': p['params'].get('initialIncomeGini'), 'initialIncomeGiniProvenance': p.get('provenance', {}).get('initialIncomeGini'),
                     'bdSize2023NumericObservations': len(sizes), 'bdBirthDeath2023NumericObservations': len(rates),
                     'bdSourceAges': sorted({r['age'] for r in sizes}), 'bdSourceNACESectors': sorted({r['nace_r2'] for r in sizes}),
                     'bdSizeClasses': sorted({r['sizeclas'] for r in sizes}),
                     'innovationFrequencyObservedInTheseSnapshots': False,
                     'ageSpecificFirmSurvivalObservedInTheseSnapshots': False})
    if observed:
        s = next(x for x in summary if x['country'] == geo)
        tenure_patch[p['code']] = {'ownerOccupancy': s['ownerHouseholdSharePct'], 'mortgagedOwnerShare': s['mortgagedOwnerHouseholdSharePct']}
        tenure_report.append({'code': p['code'], 'sourceCountry': geo,
                              'baselineOwnerOccupancyPctPeople': p['params']['ownerOccupancy'], 'candidateOwnerOccupancyPctHouseholds': s['ownerHouseholdSharePct'],
                              'baselineMortgagedOwnerSharePctPeople': p['params']['mortgagedOwnerShare'], 'candidateMortgagedOwnerSharePctHouseholds': s['mortgagedOwnerHouseholdSharePct'],
                              'ownerSourceCell': s['ownerHouseholdShareCell'], 'mortgagedSourceCell': s['mortgagedOwnerHouseholdShareCell'],
                              'referencePeriod': s['referencePeriod']})
write_json('hfcs_tenure_parameter_patch.json', tenure_patch)
write_json('hfcs_tenure_candidate.json', {'source': provenance[0], 'scope': 'Definition-aligned source-only candidate; 22 directly observed national households percentages replace existing people-based tenure counts. No EU27/euro-area substitution, no global fallback.',
                                        'countries': tenure_report,
                                        'unchangedStocks': ['initialHousingGDP', 'initialMortgageGDP'],
                                        'limitations': ['Existing allocation to richest financial households and the middle income borrower band remains assumed. No full joint distribution is inferred.', 'Wave reference periods differ across countries and are not uniformly calendar 2023.', 'Existing macro housing/debt totals have different instrument and asset coverage. This candidate corrects household counts only.', 'Changing counts alters per-owner housing and per-borrower mortgages; run distribution and macro regression gates before implementation.']})
write_csv('hfcs_tenure_country_values.csv', [{k: v for k, v in row.items() if k != 'referencePeriod'} for row in tenure_report])
write_json('coverage.json', {'modelPresets': len(profiles), 'nationalHFCSPresets': len(tenure_patch), 'nationalHFCSPresetCodes': list(tenure_patch),
                             'HFCSMissingPresetCodes': [p['code'] for p in profiles if p['code'] not in tenure_patch],
                             'rawHFCSColumns': hfcs_countries, 'euroAreaIsNotEU27': True, 'countries': coverage})
write_json('snapshot_provenance.json', {'createdAt': datetime.now(timezone.utc).isoformat(), 'sourceRoot': str(ROOT), 'sources': provenance,
                                      'definitions': {'HFCSGrossIncome': {'sheet': 'General notes and definitions', 'rows': [49, 50]}, 'HFCSWeightsAndCoverage': {'sheet': 'General notes and definitions', 'rows': [6, 8, 9, 10]}, 'HFCSReferencePeriods': {'sheet': 'Reference periods', 'rows': [3, 25]}, 'HFCSMortgageDefinition': {'sheet': 'General notes and definitions', 'rows': [64, 66]}},
                                      'accessGaps': ['No survey microdata are present or required for this extraction.', 'No employee gross-earnings distribution is supplied by these snapshots.', 'No firm age-specific or separate-sector survival observations are supplied; age TOTAL and one broad sector only.', 'No innovation-event or innovation-firm frequency observations are supplied by these snapshots.']})
print(json.dumps({'nationalHFCSCountries': len(national_countries), 'HFCSMomentRows': len(moments), 'businessSizeRows': len(size_rows), 'businessRateRows': len(rate_rows), 'tenureCandidatePresets': len(tenure_patch), 'missingHFCS': [p['code'] for p in profiles if p['code'] not in tenure_patch]}, indent=2))
