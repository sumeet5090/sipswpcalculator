<?php

declare(strict_types=1);

namespace Core;

/**
 * PdfReportStylesheet
 * Dedicated CSS stylesheet generator for Dompdf executive report templates.
 */
class PdfReportStylesheet
{
    /**
     * Generate dynamic CSS styles based on year count for optimal page flow.
     */
    public function getStyles(int $yearsCount): string
    {
        $tablePadding = ($yearsCount > 25) ? '3px 6px' : '5px 8px';
        $thPadding = ($yearsCount > 25) ? '5px 6px' : '7px 8px';
        $tableFontSize = ($yearsCount > 25) ? '7.5px' : '8.5px';
        $boxMargin = ($yearsCount > 25) ? '10px' : '16px';

        return "
            @page { margin: 24px 32px 28px 32px; }
            body { font-family: 'DejaVu Sans', sans-serif; color: #1e293b; font-size: 9px; line-height: 1.4; background-color: #ffffff; margin: 0; padding: 0; }
            .top-accent { height: 4px; background: #059669; margin-bottom: 10px; border-radius: 2px; }
            .header-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
            .header-table td { vertical-align: middle; }
            .doc-title { font-size: 18px; font-weight: bold; color: #0f172a; letter-spacing: -0.3px; margin: 0 0 2px 0; }
            .doc-subtitle { font-size: 8.5px; color: #64748b; text-transform: uppercase; letter-spacing: 0.9px; font-weight: bold; }
            .advisor-badge { background: #f8fafc; border: 1px solid #e2e8f0; padding: 5px 12px; border-radius: 6px; text-align: right; display: inline-block; max-width: 240px; }
            .advisor-label { font-size: 7.5px; color: #059669; font-weight: bold; text-transform: uppercase; letter-spacing: 0.8px; }
            .advisor-name { font-size: 10.5px; font-weight: bold; color: #0f172a; margin-top: 1px; }
            .advisor-firm { font-size: 8px; font-weight: 600; color: #334155; margin-top: 1px; }
            .advisor-reg { font-size: 7.5px; font-weight: bold; color: #059669; margin-top: 1px; }
            .advisor-contact { font-size: 7px; color: #64748b; margin-top: 1px; }
            .advisor-credentials-sub { font-size: 7.5px; color: #475569; font-weight: 600; margin-top: 2px; text-align: right; line-height: 1.25; }
            .advisor-notes-box { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #059669; border-radius: 0 6px 6px 0; padding: 6px 10px; margin-bottom: 9px; page-break-inside: avoid; }
            .advisor-notes-title { font-size: 8px; font-weight: bold; color: #059669; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
            .advisor-notes-body { font-size: 8px; color: #334155; line-height: 1.35; }
            .meta-ribbon { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 12px; margin-bottom: 10px; }
            .meta-table { width: 100%; border-collapse: collapse; font-size: 8.5px; }
            .meta-table td { color: #64748b; }
            .meta-table td strong { color: #0f172a; font-weight: bold; }
            .kpi-container { width: 100%; margin-bottom: 8px; }
            .kpi-table { width: 100%; border-collapse: separate; border-spacing: 6px 0; }
            .kpi-card { background: #ffffff; border: 1px solid #e2e8f0; border-top: 3px solid #64748b; padding: 7px 5px; border-radius: 6px; text-align: center; }
            .kpi-card.invested { border-top-color: #0f172a; background: #f8fafc; }
            .kpi-card.returns { border-top-color: #059669; background: #f0fdf4; }
            .kpi-card.swp { border-top-color: #e11d48; background: #fff1f2; }
            .kpi-card.corpus { border-top-color: #0284c7; background: #f0f9ff; }
            .kpi-card.multiplier { border-top-color: #6366f1; background: #f5f3ff; }
            .kpi-label { font-size: 7.5px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; margin-bottom: 2px; display: block; font-weight: bold; }
            .kpi-val { font-size: 12.5px; font-weight: bold; color: #0f172a; margin: 0; white-space: nowrap; }
            .section-heading { font-size: 10px; font-weight: bold; color: #0f172a; text-transform: uppercase; letter-spacing: 0.6px; padding-bottom: 3px; border-bottom: 2px solid #059669; margin-top: 16px; margin-bottom: 7px; page-break-after: avoid; }
            .config-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px 12px; margin-bottom: 8px; page-break-inside: avoid; }
            .config-table { width: 100%; border-collapse: collapse; font-size: 8.5px; }
            .config-table th { text-align: left; color: #64748b; font-weight: bold; width: 25%; padding: 2.5px 0; }
            .config-table td { text-align: left; color: #0f172a; font-weight: bold; width: 25%; padding: 2.5px 0; white-space: nowrap; }
            .phase-badge { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 8px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
            .phase-badge.sip { background: #dcfce7; color: #166534; }
            .phase-badge.swp { background: #ffe4e6; color: #9f1239; }
            .chart-box { text-align: center; margin: 4px 0 6px 0; border: 1px solid #e2e8f0; border-radius: 6px; padding: 5px; background: #ffffff; page-break-inside: avoid; width: 100%; box-sizing: border-box; }
            .chart-box img { width: auto; max-width: 100%; height: auto; max-height: 205px; display: block; margin: 0 auto; }
            .milestones-container { margin: 8px 0 0 0; page-break-inside: avoid; }
            .milestones-table { width: 100%; border-collapse: separate; border-spacing: 6px 0; table-layout: fixed; }
            .milestone-card { background: #f0fdf4; border: 1px solid #bbf7d0; border-left: 4px solid #059669; padding: 6px 6px; border-radius: 6px; text-align: center; vertical-align: top; }
            .milestone-badge { font-size: 7.5px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; color: #15803d; margin-bottom: 2px; display: block; white-space: nowrap; }
            .milestone-val { font-size: 11px; font-weight: bold; color: #0f172a; margin: 0; white-space: nowrap; }
            .milestone-sub { font-size: 7.5px; color: #475569; margin-top: 2px; white-space: nowrap; }
            .results-table-container { margin-top: 10px; }
            .results-table-container table { width: 100%; border-collapse: collapse; font-size: {$tableFontSize}; }
            .results-table-container table thead { display: table-header-group; }
            .results-table-container tr { page-break-inside: avoid; }
            .results-table-container th { background-color: #0f172a; color: #ffffff; padding: {$thPadding}; text-align: right; font-weight: bold; font-size: 7.5px; text-transform: uppercase; letter-spacing: 0.5px; }
            .results-table-container th:first-child { text-align: left; border-top-left-radius: 4px; }
            .results-table-container th:last-child { border-top-right-radius: 4px; }
            .results-table-container td { padding: {$tablePadding}; text-align: right; border-bottom: 1px solid #e2e8f0; color: #334155; white-space: nowrap; }
            .results-table-container tr:nth-child(even) td { background-color: #f8fafc; }
            .results-table-container td:first-child { text-align: left; font-weight: bold; color: #0f172a; }
            .results-table-container tr.swp-phase-row td { background-color: #fffbeb; }
            .results-table-container tr.total-row td { background-color: #ecfdf5; border-top: 2px solid #059669; border-bottom: 2px solid #059669; font-weight: bold; color: #0f172a; }
            .swp-tag { display: inline-block; background: #fef3c7; color: #92400e; font-size: 6px; padding: 1px 3px; border-radius: 3px; font-weight: bold; vertical-align: middle; margin-left: 2px; }
            .advisory-container { width: 100%; margin: 10px 0 12px 0; page-break-inside: avoid; }
            .advisory-table { width: 100%; border-collapse: separate; border-spacing: 6px 0; table-layout: fixed; }
            .advisory-card { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #4f46e5; border-radius: 0 6px 6px 0; padding: 8px 10px; vertical-align: top; }
            .advisory-card.tax { border-left-color: #4f46e5; background: #eef2ff; }
            .advisory-card.inflation { border-left-color: #d97706; background: #fffbeb; }
            .advisory-card.swp { border-left-color: #059669; background: #ecfdf5; }
            .advisory-card.swp-warn { border-left-color: #e11d48; background: #fff1f2; }
            .advisory-title { font-size: 7.5px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; color: #475569; margin-bottom: 3px; }
            .advisory-val { font-size: 12px; font-weight: bold; color: #0f172a; margin-bottom: 2px; }
            .advisory-sub { font-size: 7.5px; color: #475569; line-height: 1.35; }
            .sensitivity-table { width: 100%; border-collapse: collapse; margin: 3px 0 7px 0; font-size: 8px; page-break-inside: avoid; }
            .sensitivity-table th { background: #f1f5f9; color: #334155; border-bottom: 1.5px solid #cbd5e1; padding: 3.5px 7px; text-align: right; font-weight: bold; text-transform: uppercase; font-size: 7px; letter-spacing: 0.4px; }
            .sensitivity-table th:first-child { text-align: left; }
            .sensitivity-table td { padding: 3.5px 7px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #334155; }
            .sensitivity-table td:first-child { text-align: left; font-weight: bold; color: #0f172a; }
            .sensitivity-table tr.base-row td { background-color: #ecfdf5; font-weight: bold; color: #064e3b; }
            .review-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 11px; margin-top: 8px; page-break-inside: avoid; }
            .review-title { font-size: 8px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; color: #0f172a; margin-bottom: 4px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
            .review-list { margin: 0 0 5px 14px; padding: 0; font-size: 7.5px; color: #334155; line-height: 1.35; }
            .signoff-table { width: 100%; border-collapse: collapse; margin-top: 4px; }
            .signoff-table td { width: 50%; padding: 4px 8px 0 0; vertical-align: bottom; font-size: 7px; color: #475569; }
            .signoff-line { border-top: 1px solid #94a3b8; padding-top: 2px; margin-top: 12px; width: 90%; }
            .running-footer { position: fixed; bottom: -16px; left: 0; right: 0; font-size: 7px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 3px; }
            .running-footer-table { width: 100%; border-collapse: collapse; }
            .page-num:after { content: counter(page); }
            .purchasing-power { margin-top: 7px; padding: 7px 11px; background-color: #fffbeb; border-left: 4px solid #f59e0b; font-size: 7.5px; color: #92400e; border-radius: 0 6px 6px 0; page-break-inside: avoid; }
            .purchasing-power strong { display: block; margin-bottom: 1px; font-size: 8px; text-transform: uppercase; color: #b45309; font-weight: bold; }
            .disclaimer { margin-top: {$boxMargin}; padding: 7px 11px; background-color: #fef2f2; border-left: 4px solid #e11d48; font-size: 7.5px; color: #991b1b; border-radius: 0 6px 6px 0; page-break-inside: avoid; }
            .disclaimer strong { display: block; margin-bottom: 1px; text-transform: uppercase; font-size: 8px; font-weight: bold; }
            .doc-footer { margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0; text-align: center; color: #94a3b8; font-size: 7px; }
        ";
    }
}
