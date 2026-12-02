<?php

declare(strict_types=1);

namespace Core;

/**
 * PdfReportTemplate
 * Renders an executive, world-class HTML report template for Dompdf.
 * Refactored into modular section renderers adhering to SRP and OCP.
 */
class PdfReportTemplate implements PdfTemplateInterface
{
    private CurrencyFormatterInterface $currencyFormatter;
    /** @var array<int, array<string, mixed>>|null */
    private ?array $milestoneConfig;
    private PdfReportStylesheet $stylesheet;
    private PdfReportTableBuilder $tableBuilder;
    private ?ViewRenderer $viewRenderer;
    private PdfAdvisoryBuilder $advisoryBuilder;

    /**
     * @param array<int, array<string, mixed>>|null $milestoneConfig
     */
    public function __construct(
        CurrencyFormatterInterface $currencyFormatter,
        ?array $milestoneConfig = null,
        ?PdfReportStylesheet $stylesheet = null,
        ?PdfReportTableBuilder $tableBuilder = null,
        ?ViewRenderer $viewRenderer = null,
        ?PdfAdvisoryBuilder $advisoryBuilder = null
    ) {
        $this->currencyFormatter = $currencyFormatter;
        $this->milestoneConfig = $milestoneConfig;
        $this->stylesheet = $stylesheet ?? new PdfReportStylesheet();
        $this->tableBuilder = $tableBuilder ?? new PdfReportTableBuilder($this->currencyFormatter);
        $this->viewRenderer = $viewRenderer;
        $this->advisoryBuilder = $advisoryBuilder ?? new PdfAdvisoryBuilder($this->currencyFormatter);
    }

    private function getViewRenderer(): ViewRenderer
    {
        if ($this->viewRenderer === null) {
            $manifestPath = dirname(__DIR__, 2) . '/dist/.vite/manifest.json';
            $viewsPath = dirname(__DIR__) . '/Views';
            $this->viewRenderer = new ViewRenderer(
                new ViteHelper('production', '127.0.0.1', 5173, $manifestPath),
                'testing',
                'https://sipswpcalculator.com',
                $viewsPath,
                null,
                $this->currencyFormatter
            );
        }
        return $this->viewRenderer;
    }

    /**
     * Render the report HTML template using input parameters.
     *
     * @param array<string, mixed> $inputs
     * @return string
     */
    public function render(array $inputs): string
    {
        $client_name = trim((string) ($inputs['client_name'] ?? ''));
        if ($client_name === '') {
            $client_name = 'Valued Client';
        }
        $rawAdvisorName = trim((string) ($inputs['advisor_name'] ?? ''));
        $advisor_name = $rawAdvisorName;
        $has_custom_advisor = $rawAdvisorName !== ''
            || !empty($inputs['advisor_firm'])
            || !empty($inputs['advisor_reg_no'])
            || !empty($inputs['advisor_contact']);
        $chart_base64 = (string) ($inputs['chart_base64'] ?? '');
        $custom_disclaimer = (string) ($inputs['custom_disclaimer'] ?? '');

        $multiplier = isset($inputs['multiplier_override'])
            ? (string) $inputs['multiplier_override']
            : self::calculateMultiplier(
                (float) ($inputs['raw_invested'] ?? 0),
                (float) ($inputs['raw_corpus'] ?? 0),
                (float) ($inputs['raw_withdrawn'] ?? 0)
            );

        $proposalPrefix = (string) ($inputs['proposal_prefix'] ?? 'SWP-');
        $proposal_id = $proposalPrefix . strtoupper(substr(md5($client_name . date('Y-m-d')), 0, 8));
        $has_swp = array_key_exists('has_swp', $inputs)
            ? (bool) $inputs['has_swp']
            : ((int) ($inputs['swp_years'] ?? 0) > 0 || (float) ($inputs['swp_withdrawal'] ?? 0) > 0);
        $sym = (string) ($inputs['currency_symbol'] ?? '₹');

        if (!empty($inputs['combined_results']) && is_array($inputs['combined_results'])) {
            $table_html = $this->tableBuilder->build($inputs['combined_results'], $sym, $has_swp);
            $years_count = max(1, count($inputs['combined_results']));
        } else {
            $table_html = (string) ($inputs['table_html'] ?? '');
            $years_count = max(1, (int) ($inputs['years'] ?? 20) + ($has_swp ? (int) ($inputs['swp_years'] ?? 0) : 0));
        }

        $styles = $this->stylesheet->getStyles($years_count);

        $milestones = $this->generateMilestones($inputs);
        $milestoneColWidth = !empty($milestones)
            ? floor(100 / max(1, count($milestones))) . '%'
            : '25%';

        $disclaimerText = $custom_disclaimer ?: "Mutual fund investments are subject to market risks. Read all scheme-related documents carefully before investing. Past performance is not an indicator of future returns. Projections generated in this report are for illustrative financial planning purposes only.";
        $hasInflationCallout = array_key_exists('has_inflation_callout', $inputs)
            ? (bool) $inputs['has_inflation_callout']
            : ($sym === '₹' || $sym === 'INR');

        $configData = [
            'sym' => $sym,
            'lumpsum' => number_format((float) ($inputs['lumpsum'] ?? 0)),
            'sip' => number_format((float) ($inputs['sip'] ?? 0)),
            'years' => (int) ($inputs['years'] ?? 0),
            'stepup' => (float) ($inputs['stepup'] ?? 0),
            'rate' => (float) ($inputs['rate'] ?? 0),
            'inflation' => (float) ($inputs['inflation'] ?? 0),
            'swp_withdrawal' => number_format((float) ($inputs['swp_withdrawal'] ?? 0)),
            'swp_years' => (int) ($inputs['swp_years'] ?? 0),
            'swp_stepup' => (float) ($inputs['swp_stepup'] ?? 0),
            'swp_rate' => (float) ($inputs['swp_rate'] ?? 8),
        ];

        $kpis = [
            'invested' => (string) ($inputs['summary_invested'] ?? '0'),
            'returns' => (string) ($inputs['summary_interest'] ?? '0'),
            'withdrawn' => (string) ($inputs['summary_withdrawn'] ?? '0'),
            'corpus' => (string) ($inputs['summary_corpus'] ?? '0'),
        ];

        $kpiLabels = array_merge([
            'invested' => 'Total Invested',
            'returns' => 'Est. Returns',
            'withdrawn' => 'Total Withdrawn',
            'corpus' => 'Final Corpus',
            'multiplier' => 'Wealth Multiplier',
        ], is_array($inputs['kpi_labels'] ?? null) ? $inputs['kpi_labels'] : []);

        $calcType = strtolower(trim((string) ($inputs['calculator_type'] ?? 'combo')));
        $defaultTitle = match ($calcType) {
            'swp'     => 'Systematic Withdrawal Plan (SWP) Report',
            'lumpsum' => 'Lumpsum Wealth Growth Report',
            default   => 'Mutual Fund Investment Plan',
        };
        $defaultSubtitle = match ($calcType) {
            'swp'     => 'Inflation-Indexed Retirement Cashflow & Longevity Analysis',
            'lumpsum' => 'One-Time Capital Compounding & Tax Projection',
            default   => 'Personalized Wealth Accumulation & Retirement Strategy',
        };

        $proposal_title = (string) ($inputs['proposal_title'] ?? '');
        $doc_title = $proposal_title !== ''
            ? $proposal_title
            : (string) ($inputs['doc_title'] ?? $defaultTitle);

        $isSpecializedContext = !empty($inputs['config_rows']) && is_array($inputs['config_rows']);
        $showEquityAdvisory = array_key_exists('show_equity_advisory', $inputs)
            ? (bool) $inputs['show_equity_advisory']
            : !$isSpecializedContext;

        $advisoryMetrics = is_array($inputs['advisory_metrics'] ?? null)
            ? $inputs['advisory_metrics']
            : ($showEquityAdvisory ? $this->advisoryBuilder->buildFallbackFromInputs($inputs) : []);
        $sensitivityScenarios = is_array($inputs['sensitivity_scenarios'] ?? null)
            ? $inputs['sensitivity_scenarios']
            : [];
        $actionPlanItems = is_array($inputs['action_plan_items'] ?? null)
            ? $inputs['action_plan_items']
            : $this->advisoryBuilder->getActionPlan($calcType, $has_swp);

        $viewData = [
            'client_name'           => $client_name,
            'advisor_name'          => $advisor_name,
            'has_custom_advisor'    => $has_custom_advisor,
            'advisor_firm'          => $inputs['advisor_firm'] ?? null,
            'advisor_reg_no'        => $inputs['advisor_reg_no'] ?? null,
            'advisor_contact'       => $inputs['advisor_contact'] ?? null,
            'advisor_notes'         => $inputs['advisor_notes'] ?? null,
            'proposal_title'        => $proposal_title,
            'date_str'              => date('d M Y'),
            'review_due_date'       => date('d M Y', strtotime('+1 year')),
            'proposal_id'           => $proposal_id,
            'doc_title'             => $doc_title,
            'doc_subtitle'          => (string) ($inputs['doc_subtitle'] ?? $defaultSubtitle),
            'is_pure_swp'           => $has_swp && ((int) ($inputs['years'] ?? 0) <= 0),
            'logo_base64'           => $inputs['logo_base64'] ?? null,
            'chart_base64'          => $chart_base64,
            'multiplier'            => $multiplier,
            'has_swp'               => $has_swp,
            'styles'                => $styles,
            'table_html'            => $table_html,
            'kpis'                  => $kpis,
            'kpi_labels'            => $kpiLabels,
            'config'                => $configData,
            'config_badge'          => (string) ($inputs['config_badge'] ?? ''),
            'config_rows'           => is_array($inputs['config_rows'] ?? null) ? $inputs['config_rows'] : [],
            'milestones'            => $milestones,
            'milestone_col_width'   => $milestoneColWidth,
            'has_inflation_callout' => $hasInflationCallout,
            'disclaimer_text'       => $disclaimerText,
            'show_equity_advisory'  => $showEquityAdvisory,
            'advisory_metrics'      => $advisoryMetrics,
            'sensitivity_scenarios' => $sensitivityScenarios,
            'action_plan_items'     => $actionPlanItems,
        ];

        return $this->getViewRenderer()->render('pdf/report', $viewData);
    }

    private static function calculateMultiplier(
        float $rawInvested,
        float $rawCorpus,
        float $rawWithdrawn
    ): string {
        $totalDelivered = $rawCorpus + $rawWithdrawn;
        if ($rawInvested > 0 && $totalDelivered > 0) {
            return number_format($totalDelivered / $rawInvested, 2) . 'x';
        }
        return '1.00x';
    }



    /**
     * @param array<string, mixed> $inputs
     * @return list<array<string, mixed>>
     */
    private function generateMilestones(array $inputs): array
    {
        $milestoneTargets = [];
        if (is_array($this->milestoneConfig)) {
            foreach ($this->milestoneConfig as $item) {
                if (isset($item['value'], $item['label'])) {
                    $milestoneTargets[(int) $item['value']] = 'First ' . (string) $item['label'];
                }
            }
        }

        if (empty($milestoneTargets)) {
            $milestoneTargets = [
                10000000 => 'First ₹1 Crore',
                50000000 => 'First ₹5 Crores',
                100000000 => 'First ₹10 Crores',
                500000000 => 'First ₹50 Crores',
                1000000000 => 'First ₹100 Crores',
                5000000000 => 'First ₹500 Crores',
            ];
        }

        $found = [];

        // Scan pre-computed yearly results from InvestmentCalculator
        $combinedResults = $inputs['combined_results'] ?? [];
        $showPostTax = (bool) ($inputs['show_post_tax'] ?? false);
        if (is_array($combinedResults)) {
            foreach ($combinedResults as $row) {
                $y = (int) ($row['year'] ?? 0);
                $corpus = $showPostTax
                    ? (float) ($row['post_tax_total'] ?? $row['combined_total'] ?? 0)
                    : (float) ($row['combined_total'] ?? 0);
                foreach ($milestoneTargets as $target => $label) {
                    if (!isset($found[$target]) && $corpus >= $target) {
                        $found[$target] = [
                            'badge' => $label,
                            'target_formatted' => $this->currencyFormatter->format($target),
                            'year' => $y,
                        ];
                    }
                }
            }
        }

        return array_slice(array_values($found), 0, 4);
    }
}
