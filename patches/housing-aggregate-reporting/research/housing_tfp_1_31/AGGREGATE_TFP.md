# Whole-economy TFP reporting — 2 December 2026

The user selected the standard aggregate measure after clarification that GDP less labour income less capital income is an income-accounting residual. In this model that monetary subtraction equals net production taxes; it is not productivity.

## Definition and timing

For each selected model economy, the displayed index is

`A_t = 100 × (realGDP_t / realGDP_0) / [(K_t / K_0)^alpha × (H_t / H_0)^(1-alpha)]`.

- Output is **total real GDP**, including goods, construction and housing services at the model's base-price convention.
- Capital is the **beginning-of-period physical stock**: active and dormant productive capital plus dwelling structures. Dwelling appreciation is excluded from this real stock. New investment enters the next period's capital input.
- Labour is **all paid hours**, production plus research, rather than wages or production hours alone.
- `alpha` is the preset's existing PWT-derived capital-income weight. It is fixed for reporting, not re-estimated or tuned.
- The empirical opening economy is100. Optional settling advances it before displayed year0; it does not reset the source normalization.
- A nonpositive output, capital or hours observation makes the index undefined, not an invented huge value. Growth additionally requires a previous defined observation. Growth at the source opening is missing.

The independently checked log identity is

`100 Δln GDP = 100 Δln A + 100 alpha Δln K + 100 (1-alpha) Δln H`.

This explains why TFP can grow faster than total GDP when weighted input use falls. No coefficient or bound forces a correlation. TFP's output relation is an accounting definition, not an empirical causal estimate.

## Display scope

The existing TFP card, its two graph actions and the headline TFP effect use `aggregateTFPLevel` and `aggregateTFPGrowth`. Firm technology and the old goods-sector residual are hidden from the domestic chart menu. Their old raw keys are retained only for source replay compatibility, with the old engine frozen independently. They do not label any current domestic TFP outcome. Foreign national productivity inputs remain separately identified as outside assumptions.

No new website section or Essential parameter is introduced. There are still41Essentials. Runs remain manual. The engine's economic version remains1.31.0 because spending, production, innovation, wages, loans, taxes and house-price equations are unchanged; the Git commit and the exported `tfpDefinition` identify this reporting update.

## Validation and empirical limits

`tests/aggregate-productivity.mjs` independently reconstructs capital timing, paid-hour coverage, aggregate levels, annual rates and log growth contributions for all30presets and three common seeds over40years. Every prior numeric field is compared bit-for-bit with the frozen pre-reporting1.31 engine. Controlled housing checks require the correct supply, demographic-demand and mortgage-rate directions and prohibit house-price revaluation from creating household cash or GDP.

The residual covers the **whole represented model economy**, not the complete real national economy. Capital excludes land and quality-adjusted capital services; labour does not separately price unpaid work or owner-occupied housing-service hours. Research and public services are simplified. Changes in skills, utilisation, allocation, accounting coverage and measurement enter the residual. It is not a forecast of official national MFP and is not empirically validated just because its accounting identity holds.

The separate house-price income trial was rejected after worse retrospective HPI errors. No TFP parameter was fitted to bring its curve closer to GDP.

Primary references:

- OECD, Multifactor productivity: https://www.oecd.org/en/data/indicators/multifactor-productivity.html
- Eurostat, Experimental multifactor productivity: https://ec.europa.eu/eurostat/en/web/experimental-statistics/multifactor-productivity
- Eurostat methodological note: https://ec.europa.eu/eurostat/documents/d/statistics-under-development/methodological-note-multifactor-productivity

These sources support the growth-accounting concept; they do not validate this ABM's simplified coverage or fixed weights.
