import type { InvestmentInputs, YearResult } from '../../../types/index.ts';
import type { ExcelCellValue, ExcelTableColumn } from './ExcelTheme.ts';

export type ScheduleFieldKey =
    | 'year'
    | 'beginBalance'
    | 'sipMonthly'
    | 'annualContribution'
    | 'cumulativeInvested'
    | 'swpMonthly'
    | 'annualWithdrawal'
    | 'interest'
    | 'closingBalance'
    | 'postTax';

export interface ActiveScheduleColumn {
    field: ScheduleFieldKey;
    column: ExcelTableColumn;
    letter: string;
}

export const CORE_FORMULA_MODES = new Set([
    'combo',
    'sip',
    'swp',
    'stepup',
    'lumpsum',
    'target_corpus',
]);

/**
 * Generates live Excel formulas for Schedule rows when the mode has closed-form or monthly-FV parity,
 * and falls back cleanly to exact engine numbers + rollup/closing identities for statutory-rule modes.
 */
export function buildLiveScheduleRows(opts: {
    calcType: string;
    inputs: InvestmentInputs;
    payload: Record<string, string | number | boolean>;
    results: YearResult[];
    activeCols: ActiveScheduleColumn[];
    colLetterByField: Map<ScheduleFieldKey, string>;
    inputRef: Map<string, string>;
    firstDataRow: number;
}): ExcelCellValue[][] {
    const { calcType, inputs, payload, results, activeCols, colLetterByField, inputRef, firstDataRow } = opts;

    const beginCol = colLetterByField.get('beginBalance') ?? 'B';
    const sipMoCol = colLetterByField.get('sipMonthly');
    const annContribCol = colLetterByField.get('annualContribution');
    const cumInvCol = colLetterByField.get('cumulativeInvested');
    const swpMoCol = colLetterByField.get('swpMonthly');
    const annWdCol = colLetterByField.get('annualWithdrawal');
    const closingCol = colLetterByField.get('closingBalance') ?? 'I';

    const isCore = CORE_FORMULA_MODES.has(calcType);

    return results.map((row, idx) => {
        const r = firstDataRow + idx;
        const legacyRow = row as YearResult & { swp_annual_payout?: number };
        const annualWithdrawalNum = row.annual_withdrawal ?? legacyRow.swp_annual_payout ?? 0;
        const postTaxNum = row.post_tax_total ?? row.combined_total;

        if (isCore && row.year > 0) {
            const isPureSwp = calcType === 'swp';
            const isLumpsum = calcType === 'lumpsum';
            const sipRef = inputRef.get('sip') ?? '0';
            const sipYearsRef = inputRef.get('years') ?? String(inputs.years);
            const rateRef = inputRef.get('rate') ?? String(inputs.rate / 100);
            const stepupRef = inputRef.get('stepup') ?? '0';
            const lumpsumRef = inputRef.get('lumpsum') ?? '0';
            const corpusRef = inputRef.get('corpus') ?? lumpsumRef;
            const swpWdRef = inputRef.get('swp_withdrawal') ?? '0';
            const swpRateRef = inputRef.get('swp_rate') ?? rateRef;
            const swpStepupRef = inputRef.get('swp_stepup') ?? '0';
            const initCapRef = isPureSwp ? corpusRef : lumpsumRef;

            const yearCell: ExcelCellValue = idx === 0 ? row.year : { formula: `A${r - 1}+1`, result: row.year };
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: initCapRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };

            let sipMoCell: ExcelCellValue = 0;
            if (!isPureSwp && !isLumpsum) {
                const sipExpr = inputs.enable_swp
                    ? `IF(A${r}<=${sipYearsRef}, ROUND(${sipRef}*POWER(1+${stepupRef}, A${r}-1), 2), 0)`
                    : `ROUND(${sipRef}*POWER(1+${stepupRef}, A${r}-1), 2)`;
                sipMoCell = { formula: sipExpr, result: Math.round(row.sip_monthly ?? 0) };
            }

            const annContribCell: ExcelCellValue = sipMoCol
                ? { formula: `ROUND(${sipMoCol}${r}*12, 2)`, result: Math.round(row.annual_contribution ?? 0) }
                : Math.round(row.annual_contribution ?? 0);

            const cumInvCell: ExcelCellValue = annContribCol && cumInvCol
                ? idx === 0
                    ? { formula: `${initCapRef}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                    : { formula: `${cumInvCol}${r - 1}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                : Math.round(row.cumulative_invested ?? 0);

            let swpMoCell: ExcelCellValue = 0;
            if (isPureSwp) {
                swpMoCell = {
                    formula: `ROUND(${swpWdRef}*POWER(1+${swpStepupRef}, A${r}-1), 2)`,
                    result: Math.round(row.swp_monthly ?? 0),
                };
            } else if (inputs.enable_swp) {
                swpMoCell = {
                    formula: `IF(A${r}>${sipYearsRef}, ROUND(${swpWdRef}*POWER(1+${swpStepupRef}, A${r}-${sipYearsRef}-1), 2), 0)`,
                    result: Math.round(row.swp_monthly ?? 0),
                };
            }

            const monthlyRateExpr = isPureSwp
                ? `${swpRateRef}/12`
                : inputs.enable_swp
                    ? `IF(A${r}<=${sipYearsRef}, ${rateRef}, ${swpRateRef})/12`
                    : `${rateRef}/12`;
            const netMonthlyExpr = swpMoCol && sipMoCol
                ? `(${sipMoCol}${r}-${swpMoCol}${r})`
                : sipMoCol
                    ? `${sipMoCol}${r}`
                    : swpMoCol
                        ? `(-${swpMoCol}${r})`
                        : '0';

            const closingCell: ExcelCellValue = {
                formula: `MAX(0, FV(${monthlyRateExpr}, 12, -(${netMonthlyExpr}), -${beginCol}${r}, 1))`,
                result: Math.round(row.combined_total ?? 0),
            };

            let annWdCell: ExcelCellValue = 0;
            if (swpMoCol && annContribCol) {
                annWdCell = {
                    formula: `IF(${closingCol}${r}>0, ROUND(${swpMoCol}${r}*12, 2), MIN(ROUND(${swpMoCol}${r}*12, 2), MAX(0, ${beginCol}${r}+${annContribCol}${r})))`,
                    result: Math.round(annualWithdrawalNum),
                };
            }

            const interestExpr = annContribCol && annWdCol
                ? `${closingCol}${r}-(${beginCol}${r}+${annContribCol}${r}-${annWdCol}${r})`
                : annContribCol
                    ? `${closingCol}${r}-(${beginCol}${r}+${annContribCol}${r})`
                    : `${closingCol}${r}-${beginCol}${r}`;
            const interestCell: ExcelCellValue = {
                formula: `ROUND(${interestExpr}, 0)`,
                result: Math.round(row.interest ?? 0),
            };

            const cumWdExpr = annWdCol ? `+SUM(${annWdCol}$${firstDataRow}:${annWdCol}${r})` : '';
            const postTaxCell: ExcelCellValue = cumInvCol
                ? {
                    formula: `MAX(0, ROUND(${closingCol}${r}-MAX(0,(${closingCol}${r}${cumWdExpr}-${cumInvCol}${r})-125000)*0.125, 0))`,
                    result: Math.round(postTaxNum ?? 0),
                }
                : Math.round(postTaxNum ?? 0);

            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: yearCell,
                beginBalance: beginCell,
                sipMonthly: sipMoCell,
                annualContribution: annContribCell,
                cumulativeInvested: cumInvCell,
                swpMonthly: swpMoCell,
                annualWithdrawal: annWdCell,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: postTaxCell,
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'emi') {
            const pRef = inputRef.get('emi_principal') ?? String(row.begin_balance ?? 0);
            const rRef = inputRef.get('emi_rate') ?? '0.085';
            const yRef = inputRef.get('emi_years') ?? String(results.length);
            const emiCol = sipMoCol ?? 'C';

            const yearCell: ExcelCellValue = idx === 0 ? row.year : { formula: `A${r - 1}+1`, result: row.year };
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: pRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const emiCell: ExcelCellValue = {
                formula: `IF(A${r}<=${yRef}, ROUND(-PMT(${rRef}/12, ${yRef}*12, ${pRef}), 2), 0)`,
                result: Math.round(row.sip_monthly ?? 0),
            };
            const closingCell: ExcelCellValue = {
                formula: `IF(A${r}>=${yRef}, 0, MAX(0, FV(${rRef}/12, A${r}*12, -${emiCol}${r}, -${pRef}, 0)))`,
                result: Math.round(row.combined_total ?? 0),
            };
            const principalYrCell: ExcelCellValue = {
                formula: `MAX(0, ${beginCol}${r}-${closingCol}${r})`,
                result: Math.round(row.annual_contribution ?? 0),
            };
            const cumPrincipalCell: ExcelCellValue = annContribCol && cumInvCol
                ? idx === 0
                    ? { formula: `${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                    : { formula: `${cumInvCol}${r - 1}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                : Math.round(row.cumulative_invested ?? 0);
            const interestCell: ExcelCellValue = annContribCol
                ? { formula: `MAX(0, ${emiCol}${r}*12-${annContribCol}${r})`, result: Math.round(row.interest ?? 0) }
                : Math.round(row.interest ?? 0);

            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: yearCell,
                beginBalance: beginCell,
                sipMonthly: emiCell,
                annualContribution: principalYrCell,
                cumulativeInvested: cumPrincipalCell,
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: closingCell,
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'compound_interest') {
            const pRef = inputRef.get('ci_principal') ?? String(row.begin_balance ?? 0);
            const rRef = inputRef.get('ci_rate') ?? '0.12';
            const freqRef = inputRef.get('ci_frequency') ?? String(payload.ci_frequency ?? 12);

            const beginCell: ExcelCellValue = idx === 0
                ? { formula: pRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${beginCol}${r}*POWER(1+${rRef}/MAX(1,${freqRef}), MAX(1,${freqRef}))`,
                result: Math.round(row.combined_total ?? 0),
            };
            const interestCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: idx === 0 ? { formula: pRef, result: Math.round(row.annual_contribution ?? 0) } : 0,
                cumulativeInvested: { formula: pRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: cumInvCol
                    ? { formula: `MAX(0, ROUND(${closingCol}${r}-MAX(0,(${closingCol}${r}-${cumInvCol}${r})-125000)*0.125, 0))`, result: Math.round(postTaxNum ?? 0) }
                    : Math.round(postTaxNum ?? 0),
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'ppf') {
            const depRef = inputRef.get('ppf_deposit') ?? String(row.annual_contribution ?? 150000);
            const rRef = inputRef.get('ppf_rate') ?? '0.071';
            const isMonthly = String(payload.ppf_timing ?? 'beginning') === 'monthly';

            const beginCell: ExcelCellValue = idx === 0
                ? 0
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const depCell: ExcelCellValue = {
                formula: `MIN(150000, MAX(0, ${depRef}))`,
                result: Math.round(row.annual_contribution ?? 0),
            };
            const cumDepCell: ExcelCellValue = annContribCol && cumInvCol
                ? idx === 0
                    ? { formula: `${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                    : { formula: `${cumInvCol}${r - 1}+${annContribCol}${r}`, result: Math.round(row.cumulative_invested ?? 0) }
                : Math.round(row.cumulative_invested ?? 0);
            const interestCell: ExcelCellValue = annContribCol
                ? {
                    formula: isMonthly
                        ? `ROUND((${beginCol}${r}+${annContribCol}${r}*6.5/12)*${rRef}, 0)`
                        : `ROUND((${beginCol}${r}+${annContribCol}${r})*${rRef}, 0)`,
                    result: Math.round(row.interest ?? 0),
                }
                : Math.round(row.interest ?? 0);
            const closingCell: ExcelCellValue = annContribCol
                ? {
                    formula: `${beginCol}${r}+${annContribCol}${r}+${colLetterByField.get('interest') ?? 'F'}${r}`,
                    result: Math.round(row.combined_total ?? 0),
                }
                : Math.round(row.combined_total ?? 0);

            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: depCell,
                cumulativeInvested: cumDepCell,
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: { formula: `${closingCol}${r}`, result: Math.round(postTaxNum ?? 0) },
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'fd' && String(payload.fd_frequency ?? 'cumulative') === 'cumulative' && Number(payload.fd_years ?? results.length) % 1 === 0) {
            const pRef = inputRef.get('fd_principal') ?? String(row.begin_balance ?? 0);
            const rRef = inputRef.get('fd_rate') ?? '0.07';
            const seniorBonus = String(payload.fd_senior ?? '0') === '1' ? '+0.005' : '';
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: pRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${beginCol}${r}*POWER(1+(${rRef}${seniorBonus})/4, 4)`,
                result: Math.round(row.combined_total ?? 0),
            };
            const interestCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: idx === 0 ? { formula: pRef, result: Math.round(row.annual_contribution ?? 0) } : 0,
                cumulativeInvested: { formula: pRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: interestCell,
                closingBalance: closingCell,
                postTax: Math.round(postTaxNum ?? 0),
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'inflation') {
            const amtRef = inputRef.get('inf_amount') ?? String(row.begin_balance ?? 0);
            const rateRef = inputRef.get('inf_rate') ?? '0.06';
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: amtRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${amtRef}*POWER(1+${rateRef}, A${r})`,
                result: Math.round(row.combined_total ?? 0),
            };
            const escCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: { formula: amtRef, result: Math.round(row.annual_contribution ?? 0) },
                cumulativeInvested: { formula: amtRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: escCell,
                closingBalance: closingCell,
                postTax: closingCell,
            };
            return activeCols.map((c) => byField[c.field]);
        }

        if (calcType === 'cagr') {
            const initRef = inputRef.get('cagr_initial') ?? String(row.begin_balance ?? 0);
            const finalRef = inputRef.get('cagr_final') ?? String(row.combined_total ?? 0);
            const yrsRef = inputRef.get('cagr_years') ?? String(results.length);
            const beginCell: ExcelCellValue = idx === 0
                ? { formula: initRef, result: Math.round(row.begin_balance ?? 0) }
                : { formula: `${closingCol}${r - 1}`, result: Math.round(row.begin_balance ?? 0) };
            const closingCell: ExcelCellValue = {
                formula: `${initRef}*POWER(MAX(0.01, ${finalRef}/${initRef}), A${r}/MAX(1, ${yrsRef}))`,
                result: Math.round(row.combined_total ?? 0),
            };
            const gainCell: ExcelCellValue = {
                formula: `ROUND(${closingCol}${r}-${beginCol}${r}, 0)`,
                result: Math.round(row.interest ?? 0),
            };
            const byField: Record<ScheduleFieldKey, ExcelCellValue> = {
                year: row.year,
                beginBalance: beginCell,
                sipMonthly: 0,
                annualContribution: idx === 0 ? { formula: initRef, result: Math.round(row.annual_contribution ?? 0) } : 0,
                cumulativeInvested: { formula: initRef, result: Math.round(row.cumulative_invested ?? 0) },
                swpMonthly: 0,
                annualWithdrawal: 0,
                interest: gainCell,
                closingBalance: closingCell,
                postTax: cumInvCol
                    ? { formula: `MAX(0, ROUND(${closingCol}${r}-MAX(0,(${closingCol}${r}-${cumInvCol}${r})-125000)*0.125, 0))`, result: Math.round(postTaxNum ?? 0) }
                    : Math.round(postTaxNum ?? 0),
            };
            return activeCols.map((c) => byField[c.field]);
        }

        const mapVal: Record<ScheduleFieldKey, number> = {
            year: row.year,
            beginBalance: Math.round(row.begin_balance ?? 0),
            sipMonthly: Math.round(row.sip_monthly ?? 0),
            annualContribution: Math.round(row.annual_contribution ?? 0),
            cumulativeInvested: Math.round(row.cumulative_invested ?? 0),
            swpMonthly: Math.round(row.swp_monthly ?? 0),
            annualWithdrawal: Math.round(annualWithdrawalNum),
            interest: Math.round(row.interest ?? 0),
            closingBalance: Math.round(row.combined_total ?? 0),
            postTax: Math.round(postTaxNum ?? 0),
        };
        return activeCols.map((c) => mapVal[c.field]);
    });
}
