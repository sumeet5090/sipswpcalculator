<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\CurrencyHelper;
use Core\PdfReportStylesheet;
use Core\PdfReportTemplate;
use PHPUnit\Framework\TestCase;

class PdfReportTemplateTest extends TestCase
{
    private PdfReportTemplate $template;

    protected function setUp(): void
    {
        $currencyHelper = new CurrencyHelper();
        $stylesheet = new PdfReportStylesheet();
        $this->template = new PdfReportTemplate($currencyHelper, null, $stylesheet);
    }

    public function testRenderOutputsCompleteHtmlStructureForSip(): void
    {
        $inputs = [
            'client_name'       => 'Rajesh Kumar',
            'advisor_name'      => 'Priya Mehta',
            'sip'               => 10000,
            'years'             => 15,
            'rate'              => 12.0,
            'stepup'            => 10.0,
            'lumpsum'           => 50000,
            'currency_symbol'   => '₹',
            'summary_invested'  => '₹38.15 Lakh',
            'summary_corpus'    => '₹1.15 Crore',
            'summary_withdrawn' => '0',
            'raw_invested'      => 3815000,
            'raw_corpus'        => 11500000,
            'raw_withdrawn'     => 0,
            'table_html'        => '<table><tr><th>Year</th></tr><tr><td>1</td></tr></table>',
            'chart_base64'      => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        ];

        $html = $this->template->render($inputs);

        $this->assertStringContainsString('<!DOCTYPE html>', $html);
        $this->assertStringContainsString('Rajesh Kumar', $html);
        $this->assertStringContainsString('Priya Mehta', $html);
        $this->assertStringContainsString('DejaVu Sans', $html);
        $this->assertStringContainsString('Year-by-Year Breakdown', $html);
        $this->assertStringContainsString('3.01x', $html); // 11.5M / 3.815M ≈ 3.01x
    }

    public function testRenderIncludesSwpPhaseWhenConfigured(): void
    {
        $inputs = [
            'client_name'       => 'Anita Desai',
            'swp_withdrawal'    => 50000,
            'swp_years'         => 10,
            'swp_rate'          => 8.0,
            'years'             => 20,
            'summary_invested'  => '₹50 Lakh',
            'summary_corpus'    => '₹80 Lakh',
            'summary_withdrawn' => '₹60 Lakh',
            'raw_invested'      => 5000000,
            'raw_corpus'        => 8000000,
            'raw_withdrawn'     => 6000000,
        ];

        $html = $this->template->render($inputs);

        $this->assertStringContainsString('Retirement Income (SWP)', $html);
        $this->assertStringContainsString('Total Withdrawn', $html);
        $this->assertStringContainsString('2.80x', $html); // (8M + 6M) / 5M = 2.80x
    }

    public function testRenderEscapesXssInUserInputs(): void
    {
        $inputs = [
            'client_name'       => '<script>alert("xss")</script>',
            'advisor_name'      => '<img src=x onerror=alert(1)>',
            'custom_disclaimer' => '<iframe src="evil.com"></iframe>',
        ];

        $html = $this->template->render($inputs);

        $this->assertStringNotContainsString('<script>', $html);
        $this->assertStringNotContainsString('<img src=x', $html);
        $this->assertStringNotContainsString('<iframe', $html);
        $this->assertStringContainsString('&lt;script&gt;', $html);
    }

    public function testRenderIncludesAdvisorPracticeProfileAndExecutiveCommentary(): void
    {
        $inputs = [
            'client_name'       => 'Sanjay Singhania',
            'proposal_title'    => 'Child Higher Education Corpus Plan',
            'advisor_notes'     => 'Recommended allocation: 70% Equity Flexi-Cap, 30% Multi-Asset Allocation.',
            'advisor_name'      => 'Kavita Iyer',
            'advisor_firm'      => 'Horizon Wealth Advisory',
            'advisor_reg_no'    => 'ARN-294810',
            'advisor_contact'   => '+91 98111 22233 | kavita@horizonwealth.in',
            'years'             => 10,
            'summary_invested'  => '₹25 Lakh',
            'summary_corpus'    => '₹58 Lakh',
            'summary_withdrawn' => '0',
            'raw_invested'      => 2500000,
            'raw_corpus'        => 5800000,
            'raw_withdrawn'     => 0,
        ];

        $html = $this->template->render($inputs);

        $this->assertStringContainsString('Child Higher Education Corpus Plan', $html);
        $this->assertStringContainsString('Advisor Executive Commentary', $html);
        $this->assertStringContainsString('Recommended allocation: 70% Equity Flexi-Cap', $html);
        $this->assertStringContainsString('Kavita Iyer', $html);
        $this->assertStringContainsString('Horizon Wealth Advisory', $html);
        $this->assertStringContainsString('ARN-294810', $html);
        $this->assertStringContainsString('+91 98111 22233', $html);
        $this->assertStringContainsString('After-Tax Realization (Sec 198)', $html);
        $this->assertStringContainsString('Advisor Action Plan &amp; Annual Review Record', $html);
        $this->assertStringContainsString('Client / Investor Acknowledgment:', $html);
        $this->assertStringContainsString('running-footer', $html);
    }

    public function testRenderIncludesSensitivityCorridorAndSwpSustainabilityVerdict(): void
    {
        $calculator = new \Core\InvestmentCalculator();
        $advisoryBuilder = new \Core\PdfAdvisoryBuilder(new CurrencyHelper());
        $calcInputs = \Core\InvestmentInputs::fromValues(
            20000.0,
            10,
            12.0,
            10.0,
            true,
            40000.0,
            5.0,
            10,
            100000.0,
            8.0,
            6.0
        );
        $combined = $calculator->calculate($calcInputs);
        $advisoryData = $advisoryBuilder->buildForCore($calculator, $calcInputs, $combined);

        $inputs = array_merge($calcInputs->toTemplateData(), [
            'client_name'           => 'Meera Nair',
            'advisor_name'          => 'Vikram Shah',
            'advisor_reg_no'        => 'INA000012345',
            'combined_results'      => $combined,
            'advisory_metrics'      => $advisoryData['advisory_metrics'],
            'sensitivity_scenarios' => $advisoryData['sensitivity_scenarios'],
            'show_equity_advisory'  => true,
        ]);

        $html = $this->template->render($inputs);

        $this->assertStringContainsString('Return Sensitivity Corridor', $html);
        $this->assertStringContainsString('Conservative (-2%)', $html);
        $this->assertStringContainsString('Base Plan', $html);
        $this->assertStringContainsString('Optimistic (+2%)', $html);
        $this->assertStringContainsString('Retirement Withdrawal Check', $html);
        $this->assertStringContainsString('Sustained Full 10-Yr Horizon', $html);
        $this->assertStringContainsString('1-Year Start Delay Cost:', $html);
        $this->assertStringContainsString('TOTAL / END', $html);
    }

    public function testRenderHandlesEmptyAdvisorNamePureSwpConfigAndSpecializedActionPlan(): void
    {
        $swpHtml = $this->template->render([
            'calculator_type' => 'swp',
            'client_name'     => 'Kiran Rao',
            'advisor_name'    => '',
            'years'           => 0,
            'sip'             => 0,
            'lumpsum'         => 5000000,
            'swp_withdrawal'  => 35000,
            'swp_years'       => 15,
            'swp_rate'        => 9.0,
            'swp_stepup'      => 5.0,
            'has_swp'         => true,
        ]);

        $this->assertStringContainsString('Systematic Withdrawal Plan (SWP) Report', $swpHtml);
        $this->assertStringContainsString('sipswpcalculator.com', $swpHtml);
        $this->assertStringNotContainsString('Prepared By Advisor', $swpHtml);
        $this->assertStringContainsString('Retirement SWP Parameters', $swpHtml);
        $this->assertStringNotContainsString('Monthly SIP:', $swpHtml);

        $fdHtml = $this->template->render([
            'calculator_type' => 'fd',
            'client_name'     => 'Anita Verma',
            'config_rows'     => [['l1' => 'Deposit Principal:', 'v1' => '₹10,00,000', 'l2' => 'Rate:', 'v2' => '7.5% p.a.']],
        ]);

        $this->assertStringContainsString('TDS Threshold Check (Sec 194A)', $fdHtml);
        $this->assertStringNotContainsString('After-Tax Realization (Sec 198)', $fdHtml);
    }
}
