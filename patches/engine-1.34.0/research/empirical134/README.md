# Empirical review — engine 1.34.0

Research information cutoff: **20 December 2026**. The common opening economy remains 2023. These are revised-data diagnostics and conditional scenarios, not a reconstruction of information available in 2023 or a validated forecasting system.

## Accepted changes

| Mapping | Where applied | Evidence and limits |
| --- | --- | --- |
| Household tenure jointly with opening housing-value concentration | Austria, Cyprus, Czechia, Finland, France, Germany, Greece, Portugal, Slovakia, Spain | HFCS main-residence household shares replace percentages of people mapped to household counts. A bounded synthetic housing-concentration exponent is fitted to the existing national opening net-wealth Gini, conditional on those counts. Housing, mortgage and financial aggregates are preserved. The exponent is a proxy, not an observed joint distribution. |
| Outstanding business-loan rate response to central-bank rates | Slovenia | Through-origin annual December stock-rate changes against the ECB deposit-facility rate: training through 2018, temporal diagnostic 2019–2023. Response changes from 0.5 to 0.7658303465; rate RMSE falls from 0.41969 to 0.39324 percentage points. Opening quotes/spreads remain unchanged. This association also reflects stock composition and spreads; it is not causal contract repricing. |

All 30 presets were exercised; 11 receive changed defaults. No unsupported estimate is copied to the USA, China or missing European presets. Essential controls remain **42**, in their existing categories. There are no new page sections. Opening, refreshing, selecting a country and importing settings do not start a simulation. Unedited old defaults migrate; custom controls, pinned references and scheduled interventions remain recognizable.

The new read-only `initialHousingConcentration` is bounded to [0,3]. An exponent of one reproduces the previous housing allocation exactly. Owner and borrower identities follow the existing assumed rank rules under the source counts. Mortgage amounts follow borrower collateral while the aggregate stock is preserved. Main-residence survey scope, broader model housing, omitted non-housing real assets, pension coverage and synthetic ranks prevent interpreting this fit as a measured household copula.

## Selection and rejected changes

Calibration seeds: 2026, 9945, 17864. Separate numerical evaluation seeds: 25783, 33702, 41621, 49540, 57459. No housing exponent or exit coefficient was fitted to future macro errors. Numerical seed checks are not independent historical observations.

Of 22 national tenure observations, only 12 opening Gini targets have an attainable numerical root within the declared concentration bounds. Ten unattainable vectors remain unchanged. Italy's whole vector was then rejected by the opening-wealth country guard. Belgium passed that guard but failed the later income-inequality diagnostic; its whole vector is also unchanged. Country eligibility therefore uses already examined 2024/25 outcomes. This selection is **not an untouched forecast test**.

Other retained negative results:

- The firm-exit size mapping reduced the opening employment-death exposure error but worsened fiscal outcomes, so it was not deployed.
- SES2022 gross hourly-pay deciles support a narrower pay-dispersion proxy, but the model's disposable-income inequality worsened. It was not deployed. Gross employee pay and disposable household income are different concepts.
- Household tenure counts alone worsened opening net-wealth fit. Only the joint, screened mapping was retained.
- Pooled wage-response estimates improved some wage diagnostics but were unstable across countries, country/year effects and productivity definitions. The existing wage-link parameter remains an explicit assumption.
- TFP capital-service adjustments, sector supply chains and cross-country coefficient transfers were withheld without comparable inputs and identification. The whole-economy TFP definition is unchanged.
- Country minimum-wage institutions do not imply one universal median-indexation rule. No unsupported law was inferred from one opening wage-floor ratio.

`country_vetoes.json`, the candidate reviews, source fit reports and the wage-evidence directory retain the unsuccessful attempts. The original `RESEARCH_FINDINGS.md` is a dated candidate-stage record, not the release decision.

## Outcome checks and trade-offs

The final paired comparison uses 205 distinct paths and 8,200 annual steps: all 30 earlier presets across five evaluation seeds, plus the 11 changed presets across the same seeds. Unchanged paths are reused exactly. Fourteen outcomes are checked where comparable observations exist: GDP growth, inflation, employment, participation, investment, current account, unemployment, disposable-income inequality, real hourly wages, house prices, government deficit, debt, revenue and expenditure. Coverage is incomplete; some checks use only European national observations or one observed year. EU27 is reported separately and never pooled with its members. One seed ensemble mean supplies one prediction per country-year.

The declared engineering gates permit no more than 5% pooled RMSE deterioration for any outcome. A country veto requires both more than 20% deterioration and more than 0.5 percentage points absolute deterioration (0.005 for Gini). These are explicit engineering tolerances, not significance tests or economic laws. Accounting residuals must remain below 1e-8 relative to scale. Full values and sample definitions are in `final_review.json` and the downloadable review.

All final gates pass. Relative to 1.33, pooled GDP-growth RMSE falls **0.38%**, public-debt-ratio RMSE falls **0.46%**, and opening net-wealth RMSE across 22 direct national targets falls **9.81%** (0.072149 to 0.065073). Not every outcome improves: disposable-income-Gini RMSE rises **1.41%**, current-account-ratio RMSE rises **0.09%**, revenue-ratio RMSE rises **0.12%**, and wage-growth RMSE rises **0.008%**. These increases remain within the declared gates. Seed dispersion of opening net wealth also rises: mean country population SD from 0.011763 to 0.013392, and maximum from 0.025453 to 0.036997. It is disclosed separately rather than hidden by the better fit of ensemble means.

The separate final implementation test checks 141,900 numeric no-op comparisons, preserved opening aggregates, source-default migration, custom settings and 90 ten-year stress paths. The combined comparison checks S−I=CA and annual acquisition-cost change in NFA=CA, positive output, finite states and nonnegative policy rates. Existing wage-floor, whole-economy productivity, rate-grid, pensions, chart-interval and reset checks also pass. Startup loads all 30 presets and creates no workers or simulations. These functional checks do not prove that every economic response is empirically correct.

A constant-2023 benchmark is scored on the same available country-year subsets. It performs better than the model for GDP growth and several other outcomes; the model performs better for inflation. For example GDP-growth RMSE on their common subset is about 3.981 for the model versus 2.452 for the constant benchmark. That is a continuing forecast limitation, not removed by these small improvements. There is no claim of improved accuracy for unobserved variables, causal policy effects, all horizons or all seeds.

## Sources and reproduction

Official frozen inputs are identified by URLs, source years, retrieval dates, status flags and SHA-256 hashes. `sources/manifest.json` covers the new Eurostat and ECB snapshots; older HFCS/PWT workbooks and business demography are in the preserved source bundle. HFCS2023 has varying country reference periods. SES2022 covers employees in enterprises with at least ten employees in NACE B–S excluding O; its lognormal inference is explicitly a proxy. The compact matched SES response contains every selected quantile needed for extraction; the earlier broad-response hash remains in the historical research record, but that redundant broad response is not required for reproduction. US CPI uses BLS annual averages, China CPI uses NBS; missing matched employment/wage series are not invented. Historical negative ECB rates remain in estimation; simulated rates retain the existing nonnegative floor.

From the downloaded source root:

```bash
python3 scripts/unpack_source_fixtures.py
python3 scripts/unpack_empirical134.py
python3 scripts/build_empirical134_observations.py
node research/empirical134/compare.mjs baseline,current
node tests/empirical-validation.mjs
node tests/empirical134.mjs
node scripts/build_empirical134_report.mjs
```

Node 18+ and Python's standard library suffice for the commands above. Re-extraction of the HFCS workbook requires openpyxl; wage-panel regeneration additionally requires pandas, NumPy and SciPy. Research fitting scripts use the preserved 1.33 engine. The GitHub workflow restores the full preceding release, freezes it, applies the compact transformation, reproduces the final comparison and gates, then packages the current source. Frozen rejected studies are not falsely labelled freshly rerun in CI. Their scripts and exact source snapshots remain available.

`empirical134_forecasts_20261220.json` reserves conditional 2027/28 projections using the declared seeds, input hashes and engine version. It starts from 2023 with inputs available through the research cutoff; it is not a forecast made in 2023 or a measured current-2026 economy. Seed-mean 95% intervals omit parameter, data and structural uncertainty. Historical real-time backtesting remains blocked until complete, dated opening snapshots exist; later observations cannot silently fill them. Future observations must be scored against the archived predictions without rewriting them after the outcome is known.
