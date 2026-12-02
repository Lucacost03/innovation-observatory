# Shared-frontier and all-country TFP review — engine 1.32.0

The graph selector now accepts exact displayed labels (case insensitive), partial names and a few familiar aliases. Suggestions and exact matching use only visible metrics available for the selected economy; the home economy cannot become its own foreign donor through search. Selecting a metric redraws existing results and never runs a simulation. The alphabetical selector remains available. No section or Essential parameter was added.

## Diagnosis and correction

All 30 presets' existing 2013–2023 historical growth rates were independently rebuilt from the retained primary PWT11.0 workbook, variable `rtfpna`, and matched. Historical data were not swapped or adjusted to force a ranking. The audit also extracts 2000–2023 growth. EU27 remains a fixed2023 PPP-output-weighted mean of national growth rates, not an official consolidated TFP series.

The apparent USA/Italy reversal has several causes. Whole-economy TFP is an output/input residual, not firm technology. Changing labour hours, capital accumulation, utilisation, allocation and simplified housing coverage affect it. Italy's shrinking inputs can lift that residual even with weak GDP. Its default OECD-derived domestic frontier has greater40-year growth than the US path because the conditional source scenario assumes convergence and fading negative momentum. That is a future scenario assumption, not historical Italian performance or a validated forecast.

A separate implementation inconsistency reset this declared domestic frontier to the maximum private-firm technology every year. Thus an unusually advanced private firm became immediately accessible to every firm through the shared-frontier channel, outside the configured peer network and independently of the declared source path. Version1.32 removes that automatic maximum. The shared frontier now compounds its OECD/fixed annual input and the already configured non-business public-research increment. Private discoveries remain with their firms and spread through existing peer and foreign-adoption mechanisms. No innovation coefficient, demographic input, country multiplier or income-accounting definition was changed. A falling frontier input does not force firms to forget their own technology.

## Predeclared comparison and its limits

The recorded trial states the single candidate change before running it: keep the shared frontier on its declared path instead of taking the annual private maximum. All30 presets, three common seeds (2026,9945,17864),40years, no events:180 paths. The implementation replay independently reproduces those candidate endpoints. Maximum financial/sector relative residual is below1.6e-14. Opening observations and years1–2 real GDP/current account are unchanged. Direct tests also prevent a private outlier from resetting the shared path and verify negative fixed frontier input and saved1.31 settings/events/references.

For29 countries excluding overlapping EU27, the difference between40-year simulated average TFP growth and historical2013–2023 growth has RMSE0.8344→0.7711pp and MAE0.6893→0.6280pp. At10years, RMSE1.2103→1.1439pp and MAE1.0280→0.9712pp. These are **historical-gap plausibility screens**, comparing different periods and definitions, not forecast errors or untouched validation. No coefficient was searched or tuned. The40-year historical gap narrows in21of29countries and widens in8. All country results, including worse gaps, are retained. The change is accepted for source-path consistency and removal of automatic private-knowledge broadcast, with a modest pooled plausibility improvement; general forecast accuracy is not established.

Italy still exceeds the US in some future scenarios. In the baseline40-year screen, average TFP growth changes from about0.843% to0.733% for Italy and0.731% to0.609% for the US. The correction does not eliminate that ranking and does not claim to. Forcing US growth above every EU country, or setting Italy to exactlyzero, would fabricate a future restriction. Italy has weak productivity growth, but measured rates depend on period and coverage; Istat's 1995–2024 and2014–2024 market-sector measures are not identical to PWT's whole-economy series. OECD's source explicitly treats country productivity weakness as persistent but not permanent and permits convergence. Users can test the existing fixed-growth mode and other learning assumptions.

The aggregate TFP formula, physical-capital and paid-hour coverage, housing pricing, S−I=CA and annual NFA flow identities remain unchanged. The model still differs from quality-adjusted national capital services and labour inputs. This review does not certify macro forecasting accuracy or fix every long-run growth weakness.

## Reproduction and compatibility

- `python3 scripts/build_tfp_country_audit.py` requires pandas/openpyxl and rebuilds historical source comparisons and the compact audit from the retained PWT workbook and recorded trial. Its exact source hash is in `audit.json`.
- `node tests/metric-search.mjs` verifies every visible label, aliases, partial matches, missing names and country availability.
- `node tests/tfp-frontier.mjs` verifies all-country implemented/frozen comparisons, source-path independence, accounting and prior-release saved settings.
- `node tests/aggregate-productivity.mjs` independently reconstructs current TFP levels, timing, input coverage and the exact log growth identity. Historical1.31 parity evidence remains in the previous source/repository release.
- `trial.mjs` and `trial.json` retain the one-candidate comparison. The script replays the frozen1.31 reporting engine and applies the recorded candidate; it does not fit parameters.

The source pipeline freezes the exact1.31 reporting graph before applying this overlay. Historical tax correction studies and their strict no-other-change comparison replay that retained graph. Current taxpayer, pension, credit, trade, configuration and module-cache tests still run against1.32. Saved1.31 edits, references, events and custom inputs are preserved; output paths can change after the corrected learning channel reaches production. The versioned asset graph prevents mixing cached1.31 and1.32 modules.

Primary references checked2December2026:

- PWT11.0 (185countries,1950–2023): https://www.rug.nl/ggdc/productivity/pwt/
- OECD2025 long-run scenario assumptions and fading negative momentum: https://www.oecd.org/en/publications/2025/09/oecd-global-long-run-economic-scenarios_d58550c4/full-report/component-4.html
- OECD2025 cyclical adjustment of MFP, including Italy/US contrasts: https://www.oecd.org/en/publications/oecd-compendium-of-productivity-indicators-2025_b024d9e1-en/full-report/cyclical-adjustment-of-multifactor-productivity_249f3f4f.html
- Istat1995–2024 productivity measures and coverage: https://www.istat.it/wp-content/uploads/2025/12/REPORT_PRODUTTIVITA_2024.pdf
- BLS2025 TFP release and labour-composition/capital-input definitions: https://www.bls.gov/news.release/prod3.htm
