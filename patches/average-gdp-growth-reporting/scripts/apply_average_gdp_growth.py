"""Replace one growth result card without changing the economic simulation."""
from pathlib import Path
import sys

root=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
p=root/'dist/app.mjs';s=p.read_text()
def rep(old,new):
 global s
 assert old in s, 'Source mismatch: '+old[:100]
 s=s.replace(old,new)
rep("import {empiricalReviewHTML}","import {averageGDPGrowthComparison} from './average-gdp-growth.mjs';\nimport {empiricalReviewHTML}")
rep("result=e.data.result;result.context=pending.context;","result=e.data.result;result.averageGDPGrowth=averageGDPGrowthComparison(result.raw);result.context=pending.context;")
rep("const perCapitaGrowth=quantile(paired.map(x=>x.realGDPPerCapitaGrowth),.5),tech=", "const averageGrowth=r.averageGDPGrowth??averageGDPGrowthComparison(r.raw),tech=")
rep('<span>Real GDP per capita growth</span><strong>${signed(perCapitaGrowth)} pp</strong><small>Final-year annual growth: scenario minus reference. Accounts for population change.</small>', '<span>Average real GDP growth difference</span><strong>${averageGrowth.defined?signed(averageGrowth.difference,2):\'—\'} pp</strong><small>Scenario minus reference · average annual growth across all ${averageGrowth.periods} simulated years.</small>')
rep('Numbers above are median paired differences from the reference, not changes from the previous period. A negative gap can mean slower growth than the reference even when both paths rise.', 'The growth difference averages every annual change in total real GDP over years 1–${averageGrowth.periods}, then averages the paired seed differences. Year 0 supplies the starting GDP. This is an arithmetic average, not growth per person or compounded growth. The technology and GDP-level numbers remain median final-year gaps. A negative growth difference can occur while both economies grow.')
p.write_text(s)
print('Replaced the final-year per-capita growth card with the full-period mean real-GDP-growth difference. Economic equations unchanged.')
