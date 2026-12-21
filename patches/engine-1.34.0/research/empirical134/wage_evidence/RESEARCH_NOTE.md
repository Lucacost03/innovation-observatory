# Wage pass-through evidence and indexation candidate

No model files were edited. The evidence does **not** justify replacing the common 0.8 scenario linkage or adding a second technology lag.

## Matched panel

The retained 2023 national-accounts and household-income snapshots are cross-sections. Household disposable income is not employee pay. PWT11 supplies annual productivity and adjusted labour-income shares, but its labour share includes estimated self-employed income. Deriving wages as `labsh × realGDP / employment` would embed productivity mechanically and would not recover gross employee wages.

New official Eurostat downloads provide 1995–2025 annual total-economy domestic-concept national accounts. For 28 European presets (27 members plus EU27), gross hourly wages are:

`(D11_current_national_currency ×1000 / employee_hours_thousands) / (GDP_current / GDP_chain_volume2020)`.

The productivity measure is `realGDP2020 ×1000 / total_hours_thousands` (employees+self-employed). D1 compensation is a separate sensitivity because it also includes employer social contributions. GDP-deflated pay is an output-price-adjusted proxy; the model instead indexes contracts with its single producer price. HICP-adjusted wages are a separate purchasing-power sensitivity. No source was substituted for a median employee wage.

All 31 annual wage levels are available for 26 European presets. Estonia and Malta begin 2000 (26 levels). The panel retains 930 rows covering 30 presets and 31 years, leaving unsupported values missing. US auxiliary data are official BLS annual Q05 nonfarm-business compensation and output/hour, with benefits and imputed proprietor compensation; they are not pooled with employee gross wages. China has PWT capacity/productivity data but no matched total-economy employee-hour wage observation in this bundle. NBS urban-unit annual wage observations have different coverage and no matching annual employee-hour denominator here.

Raw values, JSON-stat flat-index coordinates and status strings are retained. The estimation excludes growth into b-flagged breaks and d-flagged definition endpoints, including corresponding lagged productivity intervals. Estimated and provisional figures remain labelled. National accounts are estimates even when no status flag appears. No interpolation was added. Derived productivity agrees with the independently published Eurostat index within 1.37e−5 relative error. Derived compensation/hour agrees with published one-decimal nominal rates within 0.0502 national-currency units/hour; relative differences are large for very small early nominal values.

## Frozen temporal split

Training is 1998–2018 (527 country-years, 27 countries), validation 2019–2023 (132 country-years), with 2024–2025 a later revised/provisional diagnostic. EU27 is a separate aggregate check and is never pooled with members. Every compared primary specification uses identical rows. Predictors use only annual productivity growth from t−1 / t−2; outcomes are realised annual wage growth in t. Dec 2026 revised vintages are not a real-time as-of 2018 information set, and annual publication delays are not simulated.

The through-origin one-lag association is 0.5439, approximate two-way country/year clustered 95% CI [0.3140,0.7738]. With two lags, coefficients are 0.3371 and 0.4161 (sum 0.7532). These are predictive associations, not causal responses.

|2019–2023 national pooled benchmark|RMSE,log-pp|MAE,log-pp|Mean prediction error,log-pp|
|---|---:|---:|---:|
|0.8×prior GDP/hour growth|4.6373|3.1353|−0.0265|
|Fitted 0.5439×prior GDP/hour growth|4.3786|2.9666|−0.4096|
|Fitted two-lag rule|4.4647|3.1050|0.0986|
|Zero real wage growth|4.3849|3.0470|−1.2232|
|Country’s training-average growth|4.1979|2.9323|0.7024|

The fitted one-lag rule lowers pooled RMSE 5.58% and MAE 5.38%, but worsens mean bias and 6 national RMSEs (Czechia, Hungary, Lithuania, Poland, Portugal, Romania); only 21/27 country RMSEs and 19/27 MAEs improve. It is not a generally dominating forecast. Two lags improve training fit but do not improve validation over one lag. Country-cluster bootstrap intervals preserve time paths but omit common calendar-shock sampling uncertainty; the holdout contains only 5 years.

Country intercepts reduce the one-lag slope to 0.1333; adding country+year intercepts gives 0.0196 on training data. PWT TFP×human-capital capacity proxy gives 0.4309 with approximate 95% CI [−0.0914,0.9533], so 0.8 remains compatible with that closer but imperfect capacity proxy. Neither measured GDP/hour nor PWT TFP×HC directly measures the engine’s completed firm technology×human-capital driver.

The existing engine already uses `lastTechnology`, so completed technology enters the wage driver with a step lag; adding an empirical t−1 lag mechanically could create a second lag. The annual producer-price indexation remains separate.

Gross-wage tax reclassification is another limit: official Lithuanian statistics report gross earnings mechanically indexed×1.289 in 2019 after employer/employee SSC changes; Romanian official metadata report an employer-to-employee SSC shift in 2018 reflected in gross pay. These are not technology gains. The primary extract leaves raw observations intact; `robustness_checks.json` marks an exploratory exclusion sensitivity. This was examined after the primary holdout, so it is not an untouched second validation.

## Minimal candidate

Retain wageAdjustment 0.8 as a visibly assumed scenario setting and keep its existing annual, nonretroactive application. Add the empirical comparison evidence and coverage, without labelling 0.5439 as its replacement. An engine-level adoption gate still needs GDP, employment, current-account and accounting outcomes across all 30 presets/seeds. This research cannot establish the user’s no-material-deterioration condition.

The narrower institutional candidate is to expose minimum-floor indexation separately from its opening ratio. Preserve all 2023 ratios and provenance. Keep the current median-linked mode as an explicit scenario, and support a nominal-anchor mode where the nominal floor stays at its opening level absent an authored law/policy change. For the US federal benchmark, nominal-anchor is the source-backed baseline candidate: CBO states that past federal increases have not been indexed, and DOL reports $7.25 since July 2009. Higher state/local floors remain outside this benchmark. A fixed median ratio would raise the nominal federal floor whenever median pay rises, which does not represent that federal rule.

Do not infer nominal or median indexation for every EU country. National procedures differ. Directive 2022/2041 Article 5(4) uses 60% of gross median/50% of gross average as indicative adequacy references, not a universal annual median-indexation formula. The CJEU 11 November 2025 judgment partly annulled Article 5(2) and the no-decrease condition in 5(3); the unamended 2022 text is not a complete statement of current requirements. Zero-added-floor presets and China’s illustrative 40% remain explicitly qualified.

`candidate_spec.json` supplies modes, event semantics, funding constraints and proposed validation gates. An absolute nominal floor must reconcile with actual hourly payroll and existing funding; holding the existing ratio constant or clipping an effective ratio is insufficient. No transfer or money creation follows from indexation.

## Files and reproduction

- `annual_panel_all30.csv`: all 30 presets and explicit missing values.
- `annual_panel_with_eligibility.csv`: identical levels/growth plus estimation masks.
- `coverage_all30.csv/json`: country definitions and coverage; unsupported US/China primary wages explicit.
- `eurostat_observation_coordinates.json`: source coordinates and original status flags.
- `download_manifest.json`: official URLs, retrieval time, source update time, SHA256 and failed direct-download statuses.
- `extraction_checks.json`, `reconciliation.csv`: source checks and PWT provenance.
- `estimation_results.json`, `split_scores.csv`, `split_predictions.csv`, `country_scores.csv`, `year_scores.csv`: estimates and all heldout outcomes.
- `robustness_checks.json`: alternate training period, Ireland, tax-shift and pandemic checks, fixed-effect sensitivity.
- `candidate_spec.json`, `indexation_coverage_all30.json`: bounded candidate and legal-status coverage.
- `primary_evidence_index.json`: primary-source URLs and web retrieval references for parent verification.

Run `python3 build_panel.py`, `python3 estimate_pass_through.py`, then `python3 robustness_checks.py` against the retained raw files. The existing PWT workbook remains read-only in the repository at the recorded hash; no external dataset is necessary for offline reconstruction. Rerunning live download URLs can retrieve revised bytes and must not be presented as the same vintage without matching hashes. All research files are confined to the authorized empirical-wage-research directory.
