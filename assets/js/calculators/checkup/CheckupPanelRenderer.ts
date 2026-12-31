import type { CurrencyFormatter } from '../CurrencyHelper.ts';
import type { ParsedFundScheme, PortfolioFeeSummary } from '../engines/CheckupTypes.ts';
import type { TaxHarvestPlanResult } from '../engines/TaxHarvestLotEngine.ts';
import type { CrashScenario, ThreeBucketPlanResult } from '../engines/ThreeBucketEngine.ts';
import type { FdVsSwpResult } from '../engines/FdVsSwpEngine.ts';
import { XirrEngine } from '../engines/XirrEngine.ts';

export interface CheckupRenderState {
    formatter: CurrencyFormatter;
    schemes: ParsedFundScheme[];
    summary: PortfolioFeeSummary;
    taxPlan: TaxHarvestPlanResult;
    threeBucket: ThreeBucketPlanResult;
    fdVsSwp: FdVsSwpResult;
    isDemoMode: boolean;
    demoPortfolioLabel: string;
    expandedSchemeIds: Set<string>;
    bucket1Years: number;
    crashScenario: CrashScenario;
}

const setTxt = (id: string, val: string): void => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
};

export function renderCheckupSummaryCards(state: CheckupRenderState): void {
    const { formatter, summary, taxPlan, threeBucket, isDemoMode, demoPortfolioLabel } = state;

    const demoBanner = document.getElementById('checkup-demo-banner');
    const demoBannerText = document.getElementById('checkup-demo-banner-text');
    if (demoBanner) {
        demoBanner.hidden = false;
        demoBanner.classList.remove('hidden');
        const dot = demoBanner.querySelector<HTMLSpanElement>('span');
        if (isDemoMode) {
            demoBanner.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300/80 text-micro font-bold text-amber-950';
            if (dot) dot.className = 'w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0';
            if (demoBannerText) {
                demoBannerText.textContent = `Demo: ${demoPortfolioLabel}`;
            }
        } else {
            demoBanner.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-micro font-bold text-emerald-900';
            if (dot) dot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0';
            if (demoBannerText) {
                demoBannerText.textContent = 'Your Portfolio';
            }
        }
    }

    setTxt('checkup-total-corpus', formatter.formatExactUnderLakh(summary.totalCorpusInr));
    setTxt(
        'checkup-corpus-sub',
        `Invested ${formatter.formatExactUnderLakh(summary.totalInvestedInr)} • ${summary.schemeCount} Fund${summary.schemeCount === 1 ? '' : 's'}`
    );

    const profitEl = document.getElementById('checkup-total-profit');
    if (profitEl) {
        const profitSign = summary.totalProfitInr >= 0 ? '+' : '';
        profitEl.textContent = `${profitSign}${formatter.formatExactUnderLakh(summary.totalProfitInr)}`;
        profitEl.className = `text-heading-sm sm:text-heading-md font-extrabold font-financial-mono mt-1 ${
            summary.totalProfitInr >= 0 ? 'text-emerald-700' : 'text-rose-700'
        }`;
    }

    const growthPctStr = summary.hasUndatedHoldings && summary.portfolioXirrPct === null
        ? 'Yearly growth needs buy dates'
        : `${XirrEngine.formatPct(summary.portfolioXirrPct)} Yearly Growth`;
    setTxt('checkup-xirr-val', growthPctStr);

    const extraFeeEl = document.getElementById('checkup-extra-fee');
    if (extraFeeEl) {
        extraFeeEl.textContent = summary.annualExtraFeeInr > 0
            ? `-${formatter.formatExactUnderLakh(summary.annualExtraFeeInr)}/yr`
            : '₹0/yr';
        extraFeeEl.className = `text-heading-sm sm:text-heading-md font-extrabold font-financial-mono mt-1 ${
            summary.annualExtraFeeInr > 0 ? 'text-amber-800' : 'text-emerald-700'
        }`;
    }
    setTxt(
        'checkup-extra-fee-sub',
        summary.annualExtraFeeInr > 0
            ? `10Y impact: ${formatter.formatExactUnderLakh(summary.tenYearFeeImpactInr)}`
            : 'All tracked funds are Direct plans'
    );

    setTxt('checkup-tax-saved', `+${formatter.formatExactUnderLakh(taxPlan.indicativeTaxSavedInr)}`);
    setTxt(
        'checkup-tax-saved-sub',
        taxPlan.recommendedHarvestedGainInr > 0
            ? `On ${formatter.formatExactUnderLakh(taxPlan.recommendedHarvestedGainInr)} gain • Sec 198`
            : '₹1.25 Lakh tax-free (Sec 198)'
    );

    setTxt('checkup-cushion-val', `${threeBucket.monthsSafeCashCushion.toFixed(0)} Months`);

    const datelessWarnEl = document.getElementById('checkup-dateless-warning');
    if (datelessWarnEl) {
        if (summary.hasUndatedHoldings) {
            datelessWarnEl.textContent = 'Holdings file loaded without buy dates: Regular-plan fee and Cash Cushion figures are exact, while Yearly Growth (XIRR) and >12-month LTCG tax-harvesting require adding a Coin Tradebook CSV/XLSX or a Detailed CAS PDF.';
            datelessWarnEl.classList.remove('hidden');
        } else {
            datelessWarnEl.classList.add('hidden');
        }
    }
}

function buildLotDetailRow(scheme: ParsedFundScheme, formatter: CurrencyFormatter): HTMLTableRowElement {
    const detailTr = document.createElement('tr');
    detailTr.dataset.lotDetailRow = scheme.id;
    detailTr.className = 'bg-slate-50/75 border-b border-slate-200/80';

    const detailTd = document.createElement('td');
    detailTd.colSpan = 8;
    detailTd.className = 'px-4 py-3';

    if (scheme.hasPurchaseDates === false || scheme.lots.length === 0) {
        const msg = document.createElement('div');
        msg.className = 'text-caption text-slate-600';
        msg.textContent = `Closing balance: ${scheme.closingUnits.toFixed(3)} units @ NAV ₹${scheme.currentNav.toFixed(2)}. Add a Coin Tradebook CSV/XLSX or Detailed CAS PDF to view purchase dates & LTCG lot splits.`;
        detailTd.appendChild(msg);
        detailTr.appendChild(detailTd);
        return detailTr;
    }

    const innerTable = document.createElement('table');
    innerTable.className = 'w-full text-left border-collapse';

    const innerHead = document.createElement('thead');
    innerHead.innerHTML = `<tr class="text-micro font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
        <th class="py-1.5 pr-3">Purchase Date</th>
        <th class="py-1.5 px-2">Tax Status</th>
        <th class="py-1.5 px-2 text-right">Units</th>
        <th class="py-1.5 px-2 text-right">Buy NAV</th>
        <th class="py-1.5 px-2 text-right">Invested</th>
        <th class="py-1.5 px-2 text-right">Current</th>
        <th class="py-1.5 pl-2 text-right">Lot Gain</th>
    </tr>`;

    const innerBody = document.createElement('tbody');
    scheme.lots.forEach((lot) => {
        const lotTr = document.createElement('tr');
        lotTr.className = 'border-b border-slate-200/50 last:border-b-0 text-caption';

        const mkCell = (text: string, cls: string) => {
            const td = document.createElement('td');
            td.className = cls;
            td.textContent = text;
            return td;
        };

        const taxText = lot.isUndatedLot
            ? 'Undated'
            : (lot.category === 'debt'
                ? `${lot.holdingDays}d • Debt`
                : (lot.isLongTerm ? `${lot.holdingDays}d • LTCG` : `${lot.holdingDays}d • STCG`));

        const taxBadgeTd = document.createElement('td');
        taxBadgeTd.className = 'py-1.5 px-2';
        const badgeSpan = document.createElement('span');
        badgeSpan.className = lot.isLongTerm
            ? 'px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-micro font-bold'
            : 'px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-micro font-bold';
        badgeSpan.textContent = taxText;
        taxBadgeTd.appendChild(badgeSpan);

        lotTr.append(
            mkCell(lot.isUndatedLot ? 'Undated lot' : lot.purchaseDate, 'py-1.5 pr-3 font-financial-mono text-slate-700'),
            taxBadgeTd,
            mkCell(lot.units.toFixed(3), 'py-1.5 px-2 text-right font-financial-mono text-slate-700'),
            mkCell(`₹${lot.buyNav.toFixed(2)}`, 'py-1.5 px-2 text-right font-financial-mono text-slate-600'),
            mkCell(formatter.formatExactUnderLakh(lot.costValue), 'py-1.5 px-2 text-right font-financial-mono text-slate-700'),
            mkCell(formatter.formatExactUnderLakh(lot.currentValue), 'py-1.5 px-2 text-right font-financial-mono font-bold text-slate-900'),
            mkCell(
                `${lot.gainInr >= 0 ? '+' : ''}${formatter.formatExactUnderLakh(lot.gainInr)}`,
                `py-1.5 pl-2 text-right font-financial-mono font-bold ${lot.gainInr >= 0 ? 'text-emerald-700' : 'text-rose-700'}`
            )
        );
        innerBody.appendChild(lotTr);
    });

    innerTable.append(innerHead, innerBody);
    detailTd.appendChild(innerTable);
    detailTr.appendChild(detailTd);
    return detailTr;
}

export function renderCheckupSchemesTable(state: CheckupRenderState): void {
    const { schemes, expandedSchemeIds, formatter } = state;

    const countEl = document.getElementById('checkup-holdings-count');
    if (countEl) countEl.textContent = String(schemes.length);

    const tbody = document.getElementById('checkup-schemes-tbody');
    if (!tbody) return;
    tbody.replaceChildren();

    schemes.forEach((s) => {
        const isExpanded = expandedSchemeIds.has(s.id);
        const tr = document.createElement('tr');
        tr.dataset.schemeRow = s.id;
        tr.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
        tr.className = 'border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer transition-colors';

        const profit = s.currentValue - s.investedCost;
        const profitPct = s.investedCost > 0 ? (profit / s.investedCost) * 100 : 0;

        const tdName = document.createElement('td');
        tdName.className = 'py-3 px-3 min-w-[200px]';
        const titleRow = document.createElement('div');
        titleRow.className = 'flex items-center gap-1.5 text-ui-xs font-bold text-slate-900';
        const chevSpan = document.createElement('span');
        chevSpan.className = 'text-micro text-slate-400 shrink-0';
        chevSpan.setAttribute('aria-hidden', 'true');
        chevSpan.textContent = isExpanded ? '▾' : '▸';
        const fundLabel = document.createElement('span');
        fundLabel.textContent = s.fundName;
        titleRow.append(chevSpan, fundLabel);

        const subFolio = document.createElement('div');
        subFolio.className = 'text-micro font-normal text-slate-500 pl-3.5 mt-0.5';
        const lotCountLabel = s.lots.length > 0 ? `${s.lots.length} lot${s.lots.length === 1 ? '' : 's'}` : 'Summary';
        subFolio.textContent = `${s.ownerLabel ? `${s.ownerLabel} • ` : ''}${s.folio} • ${s.category.toUpperCase()} • ${lotCountLabel}`;
        tdName.append(titleRow, subFolio);

        const tdPlan = document.createElement('td');
        tdPlan.className = 'py-3 px-3 whitespace-nowrap';
        const badge = document.createElement('button');
        badge.type = 'button';
        badge.dataset.togglePlan = s.id;
        badge.title = 'Click to switch between Regular (Higher Fee) and Direct fee assumptions';
        badge.className = s.plan === 'regular'
            ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-micro font-extrabold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 cursor-pointer transition-colors'
            : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-micro font-extrabold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300/80 cursor-pointer transition-colors';
        badge.textContent = s.plan === 'regular' ? 'Regular ⇄' : 'Direct ⇄';
        tdPlan.appendChild(badge);

        const tdInvested = document.createElement('td');
        tdInvested.className = 'py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono text-slate-600 whitespace-nowrap';
        tdInvested.textContent = formatter.formatExactUnderLakh(s.investedCost);

        const tdValue = document.createElement('td');
        tdValue.className = 'py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-bold text-slate-900 whitespace-nowrap';
        tdValue.textContent = formatter.formatExactUnderLakh(s.currentValue);

        const tdGain = document.createElement('td');
        tdGain.className = `py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-bold whitespace-nowrap ${profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`;
        tdGain.textContent = `${profit >= 0 ? '+' : ''}${formatter.formatExactUnderLakh(profit)}`;
        const tdGainPct = document.createElement('div');
        tdGainPct.className = 'text-micro font-normal opacity-85';
        tdGainPct.textContent = `${profitPct >= 0 ? '+' : ''}${profitPct.toFixed(1)}%`;
        tdGain.appendChild(tdGainPct);

        const tdXirr = document.createElement('td');
        tdXirr.className = s.hasPurchaseDates === false
            ? 'py-3 px-3 text-right text-caption font-semibold text-slate-500 whitespace-nowrap'
            : 'py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-bold text-slate-800 whitespace-nowrap';
        tdXirr.textContent = s.hasPurchaseDates === false ? 'Needs dates' : XirrEngine.formatPct(s.xirrPct);

        const tdFee = document.createElement('td');
        tdFee.className = `py-3 px-3 text-right text-caption sm:text-ui-xs font-financial-mono font-extrabold whitespace-nowrap ${s.annualExtraFeeInr > 0 ? 'text-amber-800' : 'text-emerald-700'}`;
        tdFee.textContent = s.annualExtraFeeInr > 0
            ? `-${formatter.formatExactUnderLakh(s.annualExtraFeeInr)}/yr`
            : '₹0/yr';

        const tdAction = document.createElement('td');
        tdAction.className = 'studio-no-print py-3 px-2 text-right whitespace-nowrap';
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.dataset.removeScheme = s.id;
        rmBtn.title = `Remove ${s.fundName}`;
        rmBtn.setAttribute('aria-label', `Remove ${s.fundName}`);
        rmBtn.className = 'text-caption font-bold text-slate-400 hover:text-rose-700 px-2 py-1 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors';
        rmBtn.textContent = '×';
        tdAction.appendChild(rmBtn);

        tr.append(tdName, tdPlan, tdInvested, tdValue, tdGain, tdXirr, tdFee, tdAction);
        tbody.appendChild(tr);

        if (isExpanded) {
            tbody.appendChild(buildLotDetailRow(s, formatter));
        }
    });
}

export function renderCheckupTaxPanel(state: CheckupRenderState): void {
    const { taxPlan, formatter } = state;

    setTxt('tax-embedded-ltcg', formatter.formatExactUnderLakh(taxPlan.totalEmbeddedLtcgInr));
    setTxt('tax-harvest-amount', formatter.formatExactUnderLakh(taxPlan.recommendedSwitchAmountInr));
    setTxt('tax-harvest-gain', formatter.formatExactUnderLakh(taxPlan.recommendedHarvestedGainInr));
    setTxt('tax-harvest-saved', formatter.formatExactUnderLakh(taxPlan.indicativeTaxSavedInr));

    const ownerStrip = document.getElementById('tax-owner-breakdown-strip');
    if (ownerStrip) {
        if (taxPlan.ownerBreakdown.length > 1) {
            ownerStrip.textContent = `Household Tax-Free Limits: ${taxPlan.ownerBreakdown.map(
                (o) => `${o.ownerLabel}: ${formatter.formatExactUnderLakh(o.harvestedGainInr)} / ${formatter.formatExactUnderLakh(o.limitInr)}`
            ).join('  •  ')}`;
            ownerStrip.classList.remove('hidden');
        } else {
            ownerStrip.classList.add('hidden');
        }
    }

    const taxDatelessEl = document.getElementById('tax-dateless-warning');
    if (taxDatelessEl) {
        if (taxPlan.hasUndatedHoldings) {
            taxDatelessEl.textContent = taxPlan.allLots.length === 0
                ? 'Purchase dates needed: your Holdings file omits buy dates, so >12-month LTCG harvest lots are paused rather than guessed. Load a Zerodha Coin Tradebook CSV/XLSX or a Detailed CAS PDF for exact FIFO tax harvesting.'
                : 'Partial date notice: dated Tradebook/CAS lots are listed below, while unmatched earlier units are kept separate and excluded from >12-month LTCG recommendations.';
            taxDatelessEl.classList.remove('hidden');
        } else {
            taxDatelessEl.classList.add('hidden');
        }
    }

    const upcomingEl = document.getElementById('tax-upcoming-banner');
    if (upcomingEl) {
        if (taxPlan.upcomingLongTermLots.length > 0) {
            const nextLot = taxPlan.upcomingLongTermLots[0];
            upcomingEl.textContent = `Heads up: "${nextLot.fundName}" has a lot only ${nextLot.daysRemainingToLtcg} days away from crossing 12 months (+${formatter.formatExactUnderLakh(nextLot.currentGainInr)} gain becomes eligible for the ₹1,25,000 tax-free limit).`;
            upcomingEl.classList.remove('hidden');
        } else {
            upcomingEl.classList.add('hidden');
        }
    }

    const tbody = document.getElementById('tax-recommendations-tbody');
    if (!tbody) return;
    tbody.replaceChildren();

    if (taxPlan.recommendations.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.className = 'py-4 px-3 text-center text-ui-xs text-slate-600';
        td.textContent = taxPlan.hasUndatedHoldings
            ? 'Purchase dates are needed to identify qualifying >12-month equity lots. Add a Tradebook CSV/XLSX or Detailed CAS PDF.'
            : 'No qualifying equity holdings held > 12 months with positive profit right now.';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    taxPlan.recommendations.forEach((rec) => {
        const tr = document.createElement('tr');
        tr.className = 'border-b border-slate-100 hover:bg-emerald-50/30';

        const tdFund = document.createElement('td');
        tdFund.className = 'py-2 px-3 text-ui-xs font-bold text-slate-900';
        tdFund.textContent = rec.fundName;
        const tdNote = document.createElement('div');
        tdNote.className = 'text-micro text-slate-500 font-normal';
        const ownerTag = rec.ownerLabel && rec.ownerLabel !== 'Primary Holder' ? `${rec.ownerLabel} • ` : '';
        tdNote.textContent = `${ownerTag}Bought ${rec.purchaseDate} (${rec.holdingDays} days)${rec.nearExitLoadRisk ? ' • Check exit load' : ''}`;
        tdFund.appendChild(tdNote);

        const tdUnits = document.createElement('td');
        tdUnits.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono text-slate-700';
        tdUnits.textContent = `${rec.switchUnits.toFixed(2)} units`;

        const tdSwitch = document.createElement('td');
        tdSwitch.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-slate-900';
        tdSwitch.textContent = formatter.formatExactUnderLakh(rec.switchAmountInr);

        const tdGain = document.createElement('td');
        tdGain.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-emerald-800';
        tdGain.textContent = `+${formatter.formatExactUnderLakh(rec.harvestedGainInr)}`;

        const tdSaved = document.createElement('td');
        tdSaved.className = 'py-2 px-3 text-right text-ui-xs font-financial-mono font-extrabold text-emerald-900';
        tdSaved.textContent = formatter.formatExactUnderLakh(rec.taxSavedInr);

        tr.append(tdFund, tdUnits, tdSwitch, tdGain, tdSaved);
        tbody.appendChild(tr);
    });
}

export function renderCheckupThreeBucketPanel(state: CheckupRenderState): void {
    const { threeBucket: b, bucket1Years, crashScenario, formatter } = state;

    setTxt('bucket1-title', `Bucket 1: ${bucket1Years}-Year Cash Cushion`);
    setTxt('bucket1-amount', formatter.formatDynamic(b.bucket1InitialInr));
    setTxt('bucket1-share', `${b.bucket1SharePct.toFixed(1)}% of corpus`);
    setTxt(
        'bucket1-sub',
        `${Math.round(b.monthsSafeCashCushion)} months × ${formatter.formatExactUnderLakh(b.initialMonthlyWithdrawalInr)}/mo kept safe in Liquid / Arbitrage funds`
    );
    setTxt('bucket2-amount', formatter.formatDynamic(b.bucket2InitialInr));
    setTxt('bucket2-share', `${b.bucket2SharePct.toFixed(1)}% of corpus`);
    setTxt('bucket3-amount', formatter.formatDynamic(b.bucket3InitialInr));
    setTxt('bucket3-share', `${b.bucket3SharePct.toFixed(1)}% of corpus`);

    const b1Bar = document.getElementById('bucket1-bar');
    const b2Bar = document.getElementById('bucket2-bar');
    const b3Bar = document.getElementById('bucket3-bar');
    if (b1Bar) b1Bar.style.width = `${b.bucket1SharePct}%`;
    if (b2Bar) b2Bar.style.width = `${b.bucket2SharePct}%`;
    if (b3Bar) b3Bar.style.width = `${Math.max(0, 100 - b.bucket1SharePct - b.bucket2SharePct)}%`;

    const comparisonSuffix = crashScenario !== 'none'
        ? ` | vs. 100% Unbuffered Equity End: ${formatter.formatDynamic(b.unbufferedEquityEndInr)} (${b.crashProtectionGainInr >= 0 ? '+' : ''}${formatter.formatDynamic(b.crashProtectionGainInr)} cushion difference)`
        : '';

    setTxt(
        'bucket-crash-verdict',
        b.equitySoldDuringCrashInr === 0
            ? `Crash Shield Held: Equity sold at loss during downturn = ₹0 (${b.survivedYears} yrs covered, end balance ${formatter.formatDynamic(b.endingPortfolioInr)}${comparisonSuffix})`
            : `Warning: Payouts dipped into Equity during crash (${formatter.formatDynamic(b.equitySoldDuringCrashInr)}). Lower monthly withdrawal slightly or raise Cash Cushion.${comparisonSuffix}`
    );

    const tbody = document.getElementById('bucket-schedule-tbody');
    if (!tbody) return;
    tbody.replaceChildren();

    b.schedule.forEach((row) => {
        const tr = document.createElement('tr');
        tr.className = row.equityReturnAppliedPct < 0
            ? 'border-b border-amber-200 bg-amber-50/70'
            : 'border-b border-slate-100 hover:bg-slate-50/70';

        const makeCell = (txt: string, cls: string) => {
            const td = document.createElement('td');
            td.className = cls;
            td.textContent = txt;
            return td;
        };

        tr.append(
            makeCell(`Yr ${row.year}`, 'py-2 px-3 text-ui-xs font-bold text-slate-900 whitespace-nowrap'),
            makeCell(formatter.formatDynamic(row.annualWithdrawalInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono text-slate-800 whitespace-nowrap'),
            makeCell(formatter.formatDynamic(row.bucket1EndInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-amber-900 whitespace-nowrap'),
            makeCell(formatter.formatDynamic(row.bucket2EndInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-indigo-900 whitespace-nowrap'),
            makeCell(formatter.formatDynamic(row.bucket3EndInr), 'py-2 px-3 text-right text-ui-xs font-financial-mono font-bold text-emerald-800 whitespace-nowrap'),
            makeCell(`${row.equityReturnAppliedPct.toFixed(1)}%`, `py-2 px-3 text-right text-ui-xs font-financial-mono font-bold whitespace-nowrap ${row.equityReturnAppliedPct < 0 ? 'text-rose-700' : 'text-emerald-700'}`),
            makeCell(row.actionNote, 'py-2 px-3 text-micro text-slate-600')
        );
        tbody.appendChild(tr);
    });
}

export function renderCheckupFdVsSwpPanel(state: CheckupRenderState): void {
    const { fdVsSwp: res, formatter } = state;

    setTxt('fd-end-corpus', formatter.formatDynamic(res.fdEndingCorpusInr));
    setTxt('fd-survived-yrs', `${res.fdSurvivedYears} yrs payouts covered`);
    setTxt('fd-total-tax', `Total Income Tax Paid (${res.effectiveSlabRatePct.toFixed(1)}% slab): ${formatter.formatDynamic(res.fdTotalTaxPaidInr)}`);

    setTxt('swp-end-corpus', formatter.formatDynamic(res.swpEndingCorpusInr));
    setTxt('swp-survived-yrs', `${res.swpSurvivedYears} yrs payouts covered`);
    setTxt('swp-total-tax', `Total LTCG Tax Paid (13.0% above ₹1,25,000/yr): ${formatter.formatDynamic(res.swpTotalTaxPaidInr)}`);

    setTxt(
        'fd-swp-verdict',
        res.wealthAdvantageInr >= 0
            ? `Equity SWP Advantage: ${formatter.formatExactUnderLakh(res.wealthAdvantageInr)} more ending corpus & ${formatter.formatExactUnderLakh(Math.max(0, res.taxSavedWithSwpInr))} lower tax vs. Bank FD at the ${res.taxSlabPct}% slab.`
            : `At these inputs, Bank FD preserves ${formatter.formatExactUnderLakh(Math.abs(res.wealthAdvantageInr))} more ending corpus.`
    );
}

export function setCheckupStatusBanner(message: string, kind: 'success' | 'error' | 'info'): void {
    const el = document.getElementById('cas-parse-status');
    if (!el) return;
    el.textContent = message;
    el.classList.remove('hidden');
    if (kind === 'error') {
        el.className = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-ui-xs font-bold text-rose-800';
    } else if (kind === 'info') {
        el.className = 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-ui-xs font-bold text-amber-900';
    } else {
        el.className = 'p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-ui-xs font-bold text-emerald-900';
    }
}
