# Empirical household and firm mapping candidates

This research reads the corrected-export baseline at `/workspace/scratch/c0ff494fd03f/innovation-empirical/restored/innovation_observatory` and writes only this research directory. It does not edit the application, add controls, contact data owners, request microdata, or publish. Source-file hashes are recorded in the JSON artifacts. The requested upstream main reference was `736a3ea7099c976d6ff75fba2c086e5d38927a66`; the current baseline includes the parent task's separate export correction.

## Directly supported scope

| Candidate | Covered presets | Missing presets | Interpretation |
| --- | --- | --- | --- |
| Existing size parameter calibrated to enterprise and employment deaths | 27 European countries plus the observed EU27 aggregate | USA, CHN | Conditional opening-state synthetic hazard calibration |
| HFCS household tenure counts | 22 European countries | BGR, DNK, POL, ROU, SWE, EU27, USA, CHN | Direct household shares; wave reference periods vary |
| SES gross-hourly-pay rank dispersion | 27 European countries | EU27, USA, CHN | Lognormal proxy derived from observed 2022 employee quantiles |

The HFCS national coverage is AUT, BEL, HRV, CYP, CZE, EST, FIN, FRA, DEU, GRC, HUN, IRL, ITA, LVA, LTU, LUX, MLT, NLD, PRT, SVK, SVN and ESP. The workbook's euro-area column is an observed regional aggregate and must not be relabelled EU27. Its 22 national surveys have different fieldwork and income reference periods; they are not uniformly calendar-year 2023 observations.

## Firm size: one existing parameter

The current engine converts four grouped employment-size classes into a synthetic lognormal capital distribution. It applies the descriptive class-level death-hazard slope to that different distribution. `exitHazards` correctly normalizes the unweighted mean hazard to the existing enterprise death rate, but the resulting employment-weighted exposure is too high relative to the already frozen employment death share.

`fit_exit_size.mjs` changes only the proposed value of `exitSizeSensitivity`, fitting the mean expected employment death share over calibration seeds **2026, 9945, 17864**. It uses the full existing parameter range **[-2, 5]**, without constraining the sign. All 28 covered observations are attainable; fitted values range from **1.1426593545 to 3.3003662602**. The maximum absolute residual in the mean fitted moment is **1.36e-14 percentage points**. The unchanged hazard normalization continues to match each preset's existing source enterprise death rate.

Validation uses seeds **25783, 33702, 41621, 49540, 57459** without refitting. Across 140 country/seed cases:

| Opening employment death exposure error, percentage points | Current mapping | Candidate |
| --- | ---: | ---: |
| MAE | 2.174704 | 0.468536 |
| RMSE | 2.402964 | 0.637323 |
| Bias | 2.174704 | 0.385137 |

Every covered preset has lower mean absolute error across these validation seeds. These are expected opening hazards under synthetic samples, not realized future exits. A seed holdout checks numerical sensitivity; it is not an untouched historical or forecast holdout. The source moment had already been inspected during earlier development. Financial defaults and later endogenous size changes can change realized exit rates.

The source `bd_size` selections contain **age=TOTAL**, **NACE B-S_X_O_S94**, and four size classes: 0, 1–4, 5–9 and 10+ employees. This does not identify firm-age survival curves, separate-sector entry/death rates, innovation-event frequencies, or causal selection by technology or distress. In particular, the unchanged `exitSelection=4` is not estimated by this calibration. The mapping remains conditional on common capital/employment shares and the unchanged synthetic technology distribution.

Use `exit_size_parameter_patch.json` for candidate values. The full report includes attainable endpoint ranges, per-country errors, flags, seeds and all cases. Run the parent's separate paired accounting and multi-outcome macro gates before deciding whether to implement it.

## Household tenure: correct the unit being counted

Existing provenance explicitly says `ownerOccupancy` and `mortgagedOwnerShare` are **percentages of people** in EU-SILC tenure categories mapped to synthetic household counts. HFCS supplies the directly relevant **percentages of households**:

- `ownerOccupancy`: B1, row 8, “owns HMR”.
- `mortgagedOwnerShare`: X1, row 13, owners with a mortgage. It exactly equals E1, row 10, has HMR mortgage debt, in every extracted national column.

`hfcs_tenure_parameter_patch.json` contains exactly these two existing parameters for 22 directly observed national presets. No missing country or EU aggregate is imputed. Examples: Austria changes **54.3 → 48.2% owners** and **23.5 → 14.0% mortgaged owners**; Italy **75.2 → 74.5%** and **13.7 → 11.7%**. Exact workbook cells, standard errors and country reference periods accompany the extracts.

This is a narrower candidate than inventing a new housing/debt copula. Existing `Society.initialize` preserves aggregate housing and mortgage stocks while changing owner and borrower counts. It therefore changes amounts per owner/borrower and can affect later cash constraints; the central macro/distribution gates still matter. Source stock coverage also differs: HFCS tenure is about the main residence, whereas model housing and house-purchase loan stocks are broader/incompletely matched instruments.

HFCS B3 supplies owner incidence by gross-household-income bins; E5 supplies **any-debt** incidence by income and age. E5 must not be relabelled mortgage incidence. I1/I2 give gross-household-income medians/means by tenure. These are useful retained joint moments, but they do not determine the full housing–mortgage–pay joint distribution. They cannot justify replacing the richest-financial-household owner allocation or middle-earnings-band borrower allocation with a claimed measured copula. The current `.4` income–financial-wealth rank correlation remains unestimated.

## Gross hourly earnings: separate source concepts

The existing engine fits both opening disposable household income and persistent pay ranks to `initialIncomeGini`. HFCS I3 is not a suitable direct wage replacement: its gross household income includes pensions, transfers, rental income and other capital income across household members.

The parent task supplied the official frozen SES2022 `earn_ses_hourly` dataset. Exact selectors are `freq=A`, `nace_r2=B-S_X_O`, `isco08=TOTAL`, `worktime=TOTAL`, `age=TOTAL`, `sex=T`, `time=2022`, with indicators `D1_E_EUR`, `MED_E_EUR`, `D9_E_EUR`. All 27 national preset triplets are present with no observation flags. All three selected EU27 values are missing; USA and China are absent.

The candidate uses:

\[
\sigma=\frac{\log(D9/D1)}{2\Phi^{-1}(0.9)},\qquad
G_{\text{lognormal}}=2\Phi(\sigma/\sqrt{2})-1=\operatorname{erf}(\sigma/2).
\]

This is a **derived lognormal pay-dispersion proxy**, not an observed wage Gini. Values span **0.1689709–0.3329578**. Source median is retained as a shape check: median / sqrt(D1×D9) is **0.7233 Portugal, 0.7950 Cyprus, 0.8337 Ireland**, and **0.9999 Belgium**. The considerable asymmetry is not fitted away. Two deciles do not identify distribution tails or the true population Gini.

Official SES metadata defines gross hourly pay from reference-month gross remuneration and hours paid, with enterprises of at least ten employees in NACE B–S excluding O. The reference month is generally October. Mapping that employee distribution to model household-group pay recipients, retaining its shape into the 2023 opening economy and assuming persistent ranks remain explicit proxies. Source: https://ec.europa.eu/eurostat/cache/metadata/en/earn_ses_main_esms.htm.

Keep `initialIncomeGini` for opening disposable income. A separate hidden read-only `initialEarningsGini` can set persistent hourly-pay ranks. For EU27/USA/CHN, explicitly preserve the former `initialIncomeGini` pay mapping; a generic new 0.30 default must not silently change them. Preserve old-configuration behavior deliberately during import/migration. The source-only patch contains only the 27 supported values.

`earnings_proxy_diagnostics.mjs` inspects canonical equal-weight hourly ranks after the existing opening wage floor, without running endogenous paths. Across the same eight declared seeds (216 cases), mean absolute log(D9/D1) discrepancy falls **0.180685 → 0.048646**, with RMS discrepancy **0.225429 → 0.062489**. Target Gini is preserved to <1.4e-15 by existing wage preparation, but quantile spread is not matched exactly. These are not measurements of actual funded payroll, which also depends on employment and hours; they are not independent historical accuracy tests.

The supplied earnings gzip has SHA-256 `ded4bdeea5a5bac2542f5f0e16c82aeeea83e55c70b73cf513cffef3544dd6ae`. At extraction time the parent's source manifest did not contain its retrieval entry. The retrieving task must add that actual entry before release; this research does not invent a retrieval timestamp.

## Reproducible artifacts

Run the four scripts in this directory; defaults use the current baseline and output directory above:

```bash
python3 extract_observed_moments.py
node fit_exit_size.mjs
python3 extract_earnings_candidate.py
node earnings_proxy_diagnostics.mjs
```

`extract_observed_moments.py` verifies all four local official snapshot hashes against existing manifests. It produces 9,821 cell records across 26 relevant HFCS tables and 23 country/area columns, including 184 missing or suppressed cells; 875 raw size observations and 208 birth/death observations; explicit 30-preset coverage; and country-level observed moments. Missing values remain missing. Published cells are retained without rescaling: tenure categories sum to 99.9–100.1% because of rounding, and income-bin consistency discrepancies are recorded rather than hidden.

Primary handoff files:

- `exit_size_candidate.json`, `exit_size_country_values.csv`, `exit_size_parameter_patch.json`.
- `hfcs_tenure_candidate.json`, `hfcs_tenure_country_values.csv`, `hfcs_tenure_parameter_patch.json`.
- `earnings_rank_candidate.json`, `earnings_rank_country_values.csv`, `earnings_rank_parameter_patch.json`, `earnings_proxy_diagnostics.json`.
- `hfcs_country_moments.json`, `hfcs_observed_moments.csv`, `business_country_moments.json`, `business_size_observations.csv`, `business_birth_death_observations.csv`, `coverage.json`, `snapshot_provenance.json`.

During the final input check, the parent task had extended the baseline parameter registry with the hidden `initialEarningsGini=-1` field. The recorded earlier parameter hash remains available in `/workspace/scratch/c0ff494fd03f/innovation-live/restored/innovation_observatory/dist/parameters.mjs`; the calibration report deliberately retains the inputs actually used. This registry addition alone is unused by the then-current engine and does not change the reported fit. Later central implementation changes should be treated as a different source version when rerunning these scripts.

The central task owns implementation, full regression checks and the macro acceptance decision. No candidate here estimates a causal policy multiplier or chooses coefficients against future GDP signs.
