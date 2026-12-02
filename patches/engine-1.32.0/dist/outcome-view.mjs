import {tfpComparisonHTML} from './tfp-audit-view.mjs';
import {debtBridgeHTML,calendarLabel}from './revision130-view.mjs';
import {FISCAL_LATEST}from './fiscal-latest-data.mjs';
import {renderRevision126Outcomes}from './revision126-view.mjs';
const el=id=>document.getElementById(id);
const fmt=(value,digits=2)=>Number.isFinite(value)?value.toLocaleString('en-GB',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'—';
const sum=(rows,key)=>rows.reduce((s,row)=>s+(row[key]??0),0);

export function renderIncomeOutcomes(result,year,benchmark){
  const side=el('outcome-economy').value,run=result.first[side],row=run.rows[year];
  el('outcome-year-label').textContent=calendarLabel(row);
  el('income-context').textContent=`${side==='scenario'?'Scenario':'Reference'} seed ${run.seed} · ${calendarLabel(row)}. Labour and capital divide GDP income excluding net taxes. The two shares total 100%; they are income shares, not contributions to GDP growth.${row.initialObservation?' Year 0 shows normalised opening benchmarks.':''}`;
  const defined=row.factorIncomeSharesDefined!==0;
  const income=[['Labour income · model payroll proxy',row.labourIncome,row.labourIncomeShare],['Capital income · gross operating surplus',row.grossCapitalIncome,row.capitalIncomeShare]];
  // Round labour first and take the complement so the displayed total is100.
  const labourRounded=Number(row.labourIncomeShare.toFixed(1));
  el('income-breakdown').innerHTML=`<table><caption>Labour and capital income in GDP</caption><thead><tr><th>Income</th><th>Nominal units</th><th>Share of the two incomes</th></tr></thead><tbody>${income.map(([label,value],i)=>`<tr><th scope="row">${label}</th><td>${fmt(value)}</td><td>${defined?fmt(i===0?labourRounded:100-labourRounded,1)+'%':'—'}</td></tr>`).join('')}</tbody><tfoot><tr><th>GDP income excluding net taxes</th><td>${fmt(row.factorIncomeGDP)}</td><td>${defined?'100.0%':'—'}</td></tr></tfoot></table>${defined?'':'<p class="small muted">Shares are undefined when combined labour and capital income is not positive.</p>'}`;
  el('tfp-level-value').textContent=fmt(row.aggregateTFPDefined?row.aggregateTFPLevel:NaN,2);
  el('tfp-level-note').textContent=`Economy before settling = 100 · reference at this year ${fmt(result.first.baseline.rows[year].aggregateTFPDefined?result.first.baseline.rows[year].aggregateTFPLevel:NaN,2)}${result.params.burnIn>0?'. Settling has already advanced the economy before displayed year 0.':''}`;
  el('tfp-benchmark-note').textContent=`Historical PWT national TFP growth, 2013–2023: ${fmt(row.observedTFPGrowth,2)}% per year. This is a source comparison, not a future growth target. `+(row.aggregateTFPGrowthDefined?`This year, real GDP growth (${fmt(row.aggregateGDPLogGrowth)} log points) equals TFP (${fmt(row.aggregateTFPLogContribution)}) plus weighted capital (${fmt(row.aggregateCapitalLogContribution)}) and paid hours (${fmt(row.aggregateHoursLogContribution)}). TFP can grow faster than GDP when input use falls.`:'Annual TFP growth starts in year 1; year 0 is the opening level.');
  el('tfp-comparison').innerHTML=tfpComparisonHTML(result,run,year);
  const deficitTarget=el('deficit-outcome');if(deficitTarget)deficitTarget.textContent=row.publicDeficitRatioDefined?`Government ${row.publicDeficit>=0?'deficit':'surplus'} / nominal GDP: ${fmt(Math.abs(row.publicDeficitGDP))}%. Chart values are positive for a deficit and negative for a surplus. Total expenditure minus total revenue includes the fiscal capital coverage; bond principal repayments are financing, not expenses.${row.initialObservation?' Year0 is the source-year annual reference, not a payment into opening stocks.':''}`:'Government deficit / GDP is unavailable for this year.';
  const detail=el('fiscal-outcome-detail'),latest=FISCAL_LATEST[result.context?.countryCode]?.latest;if(detail)detail.innerHTML=(latest?`<p class="small muted">Latest observed ${latest.year} deficit: ${fmt(latest.deficitGDP)}% of GDP (negative = surplus). The selected row is ${row.calendarYear}, ${row.initialObservation?'the 2023 opening observation':'a simulated outcome'}. <a href="${latest.sourceURL}" target="_blank" rel="noreferrer">Same-scope official reference</a></p>`:'')+debtBridgeHTML(row);
  const history=run.rows.slice(1,year+1),current=key=>row.initialObservation?'—':fmt(row[key],key==='loanWriteoffs'?2:0);
  el('distress-breakdown').innerHTML=`<table><caption>Debt events and losses</caption><thead><tr><th>Event</th><th>This year</th><th>Since year 1</th></tr></thead><tbody>${[
    ['Payment-default events','defaults'],['Debt restructurings','debtRestructurings'],['Exits after payment default','financialExits'],['Loan write-offs · nominal units','loanWriteoffs']
  ].map(([label,key])=>`<tr><th scope="row">${label}</th><td>${current(key)}</td><td>${history.length?fmt(sum(history,key),key==='loanWriteoffs'?2:0):'—'}</td></tr>`).join('')}</tbody></table>`;
  el('distress-note').textContent=row.initialObservation?'Year 0 is the opening economy. Annual debt events begin in year 1.':
    `${fmt(row.lateInterestFirms,0)} firms paid less than their current interest due this year. A default requires the configured number of consecutive unpaid-interest years. Zero in the last year can coexist with earlier events. Cumulative counts are events; a firm can appear more than once. Closures for other reasons can also cause loan write-offs.`;
  el('treasury-outcome').textContent=row.initialObservation?`Opening treasury liquidity: ${fmt(row.governmentDeposits)} units. Opening government equity: ${fmt(row.governmentPublicEquity)} units.`:
    `Public current ${row.publicSaving>=0?'surplus':'deficit'}: ${fmt(Math.abs(row.publicSaving))} nominal units. Bonds repaid: ${fmt(row.publicBondRedemptions)}. Treasury cash: ${fmt(row.governmentDeposits)}; cash target: ${fmt(row.treasuryCashTarget)}. Government dividend income: ${fmt(row.governmentFirmDividends)}.`;
  renderRevision126Outcomes(result,run,row,result.context?.countryCode);
  el('government-asset-note').textContent=benchmark?`2023 source benchmarks: treasury cash ${fmt(benchmark.governmentCashGDP,1)}% of GDP; equity and investment fund shares ${fmt(benchmark.governmentEquityGDP,1)}%. The wider observed equity portfolio is mapped to stakes in modeled firms. Treasury cash above the target repays bonds pro rata. Principal repayment is a financial transaction; it is not income or GDP. Cash can also repay bonds during a current deficit if it exceeds the liquidity target. Once debt is fully repaid, remaining cash stays recorded as an asset.`:'';
}
