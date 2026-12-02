# House-price display and controlled demand trial — 2 December 2026

The existing engine already prices dwellings. Its nominal target is the producer-price level multiplied by population relative to dwelling structures and a mortgage-rate demand factor. More dwelling supply reduces the target, greater demographic demand raises it and higher mortgage rates reduce it. The existing adjustment coefficient and ±15% annual safety bounds are unchanged. Construction, physical depreciation and policy-linked mortgage financing already change supply and funded orders. Revaluation affects wealth and collateral; existing-home trades and capital gains are not extra GDP.

This update names the metric **House price index**, adds a direct button to the existing Prices and inflation panel, and explains the level in the existing chart caption. It introduces no section or Essential parameter and changes no model equation, source preset or saved scenario.

One predeclared trial added a unit elasticity to lagged real cash income per person in the price target. Both variants ran30presets ×3common seeds ×40annual steps:180paths. Sector and finance residuals remained below1.6e−14. Against revised2024/2025 annual-average house-price indices, pooled29-country RMSE worsened13.6885→14.4389 index points; MAE11.0799→11.6362. The trial is rejected; it is not part of the production engine. EU27 is scored separately from the29countries. These are conditional retrospective diagnostics, not untouched forecast tests. No coefficient was tuned.

Official2023–2025 annual Eurostat total-purchase HPI observations cover26members andEU27. Greece, USA and China use BIS selected nominal residential-property prices, with an arithmetic mean of four quarters and no incomplete-year extrapolation. Raw responses, exact URLs, retrieval dates, source flags and SHA256 hashes are retained. The official indices cover broader property concepts, often including land; the model represents structures. Cross-country definitions and the annual-average/end-year mapping remain limitations.

Reproduce with:

```sh
python3 research/housing_tfp_1_31/fetch_hpi.py
node research/housing_tfp_1_31/trial_income.mjs
```

`hpi_observations.json` additionally retains the BIS annual means and its XML response. `diagnose.mjs` retains90baseline paths used to investigate the separate technology/GDP question. The user selected standard whole-economy TFP. Its reporting definition and exact economic-path checks are documented in AGGREGATE_TFP.md.

Primary methodological sources:
- https://www.ecb.europa.eu/press/financial-stability-publications/macroprudential-bulletin/focus/2022/html/ecb.mpbu202210_focus2.en.html
- https://economy-finance.ec.europa.eu/publications/housing-european-union-market-developments-underlying-drivers-and-policies_en
- https://ec.europa.eu/eurostat/web/housing-price-statistics/information-data
- https://data.bis.org/topics/RPP
