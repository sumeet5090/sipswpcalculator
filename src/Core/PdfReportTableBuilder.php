<?php

declare(strict_types=1);

namespace Core;

/**
 * PdfReportTableBuilder
 * Builds clean, canonical, and mathematically verified tabular cashflow ledgers
 * directly from calculated server schedules for institutional PDF generation.
 */
class PdfReportTableBuilder
{
    private CurrencyFormatterInterface $formatter;

    public function __construct(CurrencyFormatterInterface $formatter)
    {
        $this->formatter = $formatter;
    }

    /**
     * Build clean, semantic HTML table for Dompdf rendering with Post-Tax column & Horizon Summary footer.
     *
     * @param array<int, array<string, mixed>> $schedule Yearly breakdown rows
     * @param string $currencySymbol
     * @param bool $hasSwp
     * @return string
     */
    public function build(array $schedule, string $currencySymbol = '₹', bool $hasSwp = false): string
    {
        if (empty($schedule)) {
            return '<table class="breakdown-table"><tbody><tr><td style="text-align:center; padding: 12px; color: #64748b;">No cashflow data available.</td></tr></tbody></table>';
        }

        $html = '<table class="breakdown-table">';
        $html .= '<thead><tr>';
        $html .= '<th style="text-align: left; width: 11%;">Year</th>';
        $html .= '<th style="text-align: right;">Annual Invested</th>';
        $html .= '<th style="text-align: right;">Total Invested</th>';

        if ($hasSwp) {
            $html .= '<th style="text-align: right;">Annual Payout</th>';
            $html .= '<th style="text-align: right;">Total Payout</th>';
        }

        $html .= '<th style="text-align: right;">Annual Gain</th>';
        $html .= '<th style="text-align: right;">Year-End Corpus</th>';
        $html .= '<th style="text-align: right;">Post-Tax Value</th>';
        $html .= '</tr></thead>';
        $html .= '<tbody>';

        $sumAnnualContrib = 0.0;
        $sumAnnualWithdrawal = 0.0;
        $sumAnnualInterest = 0.0;
        $lastTotalInvested = 0.0;
        $lastTotalWithdrawn = 0.0;
        $lastCorpus = 0.0;
        $lastPostTax = 0.0;
        $renderedRows = 0;

        foreach ($schedule as $row) {
            $year = (int) ($row['year'] ?? 0);
            if ($year === 0 && count($schedule) > 1) {
                continue; // Skip year 0 initialization row if multi-year schedule exists
            }

            $annualContrib = (float) ($row['annual_contribution'] ?? 0);
            $totalInvested = (float) ($row['cumulative_invested'] ?? 0);
            $annualWithdrawal = (float) ($row['annual_withdrawal'] ?? 0);
            $totalWithdrawn = (float) ($row['cumulative_withdrawals'] ?? 0);
            $annualInterest = (float) ($row['interest'] ?? 0);
            $corpus = (float) ($row['combined_total'] ?? 0);
            $postTax = (float) ($row['post_tax_total'] ?? $corpus);

            $sumAnnualContrib += $annualContrib;
            $sumAnnualWithdrawal += $annualWithdrawal;
            $sumAnnualInterest += $annualInterest;
            $lastTotalInvested = $totalInvested;
            $lastTotalWithdrawn = $totalWithdrawn;
            $lastCorpus = $corpus;
            $lastPostTax = $postTax;
            $renderedRows++;

            $isSwpPhase = $hasSwp && $annualWithdrawal > 0.0 && $annualContrib <= 0.0;
            $rowClass = $isSwpPhase ? ' class="swp-phase-row"' : '';

            $html .= "<tr{$rowClass}>";
            $html .= '<td style="text-align: left; font-weight: bold; color: #0f172a;">Year ' . $year . ($isSwpPhase ? ' <span class="swp-tag">SWP</span>' : '') . '</td>';
            $html .= '<td style="text-align: right;">' . htmlspecialchars($this->formatter->format($annualContrib)) . '</td>';
            $html .= '<td style="text-align: right;">' . htmlspecialchars($this->formatter->format($totalInvested)) . '</td>';

            if ($hasSwp) {
                $html .= '<td style="text-align: right; color: #e11d48;">' . ($annualWithdrawal > 0 ? htmlspecialchars($this->formatter->format($annualWithdrawal)) : '—') . '</td>';
                $html .= '<td style="text-align: right; color: #e11d48;">' . ($totalWithdrawn > 0 ? htmlspecialchars($this->formatter->format($totalWithdrawn)) : '—') . '</td>';
            }

            $html .= '<td style="text-align: right; color: #059669;">' . htmlspecialchars($this->formatter->format($annualInterest)) . '</td>';
            $html .= '<td style="text-align: right; font-weight: bold; color: #0f172a;">' . htmlspecialchars($this->formatter->format($corpus)) . '</td>';
            $html .= '<td style="text-align: right; color: #4f46e5;">' . htmlspecialchars($this->formatter->format($postTax)) . '</td>';
            $html .= '</tr>';
        }

        if ($renderedRows > 0) {
            $html .= '<tr class="total-row">';
            $html .= '<td style="text-align: left;">TOTAL / END</td>';
            $html .= '<td style="text-align: right;">' . htmlspecialchars($this->formatter->format($sumAnnualContrib)) . '</td>';
            $html .= '<td style="text-align: right;">' . htmlspecialchars($this->formatter->format($lastTotalInvested)) . '</td>';

            if ($hasSwp) {
                $html .= '<td style="text-align: right; color: #be123c;">' . htmlspecialchars($this->formatter->format($sumAnnualWithdrawal)) . '</td>';
                $html .= '<td style="text-align: right; color: #be123c;">' . htmlspecialchars($this->formatter->format($lastTotalWithdrawn)) . '</td>';
            }

            $html .= '<td style="text-align: right; color: #047857;">' . htmlspecialchars($this->formatter->format($sumAnnualInterest)) . '</td>';
            $html .= '<td style="text-align: right;">' . htmlspecialchars($this->formatter->format($lastCorpus)) . '</td>';
            $html .= '<td style="text-align: right; color: #4338ca;">' . htmlspecialchars($this->formatter->format($lastPostTax)) . '</td>';
            $html .= '</tr>';
        }

        $html .= '</tbody></table>';
        return $html;
    }
}
