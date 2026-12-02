<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\AdminDashboardPresenter;
use PHPUnit\Framework\TestCase;

class AdminDashboardPresenterTest extends TestCase
{
    private AdminDashboardPresenter $presenter;

    protected function setUp(): void
    {
        $this->presenter = new AdminDashboardPresenter();
    }

    public function testFormatForViewWithEmptyStats(): void
    {
        $viewData = $this->presenter->formatForView([]);

        $this->assertSame(0, $viewData['totalCalculations']);
        $this->assertSame('0.0', $viewData['avgStepUpPct']);
        $this->assertSame(0, $viewData['stepUpSIP']);
        $this->assertSame(0, $viewData['flatSIP']);
        $this->assertSame('0.0', $viewData['tableViewEngagement']);
        $this->assertSame(0.0, $viewData['avgFinalCorpus']);
        $this->assertSame('0.00', $viewData['avgWealthMultiplier']);
        $this->assertSame('0.0', $viewData['b2bAdvisorRate']);
        $this->assertSame('0.0', $viewData['inflationRate']);
        $this->assertSame('1.0', $viewData['avgIterations']);
        $this->assertSame('0.0', $viewData['avgScrollDepth']);
        $this->assertSame(0, $viewData['avgDwellTime']);

        $this->assertSame('[]', $viewData['volumeLabels']);
        $this->assertSame('[]', $viewData['volumeData']);
        $this->assertSame('[]', $viewData['currencyLabels']);
        $this->assertSame('[]', $viewData['currencyData']);
        $this->assertSame('[]', $viewData['currencyColorsJson']);
        $this->assertSame('[0,0]', $viewData['stepUpDoughnutData']);
        $this->assertSame('[]', $viewData['durationLabels']);
        $this->assertSame('[]', $viewData['durationData']);
        $this->assertSame('[]', $viewData['ambitionLabels']);
        $this->assertSame('[]', $viewData['ambitionData']);
        $this->assertSame('[]', $viewData['deviceLabels']);
        $this->assertSame('[]', $viewData['deviceData']);
        $this->assertSame('[]', $viewData['goalModeLabels']);
        $this->assertSame('[]', $viewData['goalModeData']);
        $this->assertSame('[]', $viewData['referrerLabels']);
        $this->assertSame('[]', $viewData['referrerData']);
        $this->assertSame('[]', $viewData['studioTabLabels']);
        $this->assertSame('[]', $viewData['studioTabData']);
        $this->assertSame('[]', $viewData['strategyStarterLabels']);
        $this->assertSame('[]', $viewData['strategyStarterData']);
        $this->assertSame('[]', $viewData['calcTypeLabels']);
        $this->assertSame('[]', $viewData['calcTypeData']);
        $this->assertSame('0.0', $viewData['exportConversionRate']);
        $this->assertSame('(0 / 0) PDFs with custom branding', $viewData['b2bRatioText']);
        $this->assertSame('[0,0,0,0,0,0,0,0]', $viewData['studioFunnelData']);
        $this->assertSame('[0,0,0,0,0]', $viewData['exportFunnelData']);
        $this->assertSame(0, $viewData['funnelSummary']['totalCasLoads']);
        $this->assertSame(0, $viewData['funnelSummary']['totalExcelAll']);
    }

    public function testFormatForViewWithPopulatedStats(): void
    {
        $stats = [
            'totalCalculations'   => 150,
            'avgStepUpPct'        => 10.5,
            'stepUpSIP'           => 100,
            'flatSIP'             => 50,
            'tableViewEngagement' => 75.2,
            'avgFinalCorpus'      => 35000000.0,
            'avgWealthMultiplier' => 3.45,
            'b2bAdvisorRate'      => 12.0,
            'inflationRate'       => 45.0,
            'avgIterations'       => 4.2,
            'avgScrollDepth'      => 82.5,
            'avgDwellTime'        => 95.0,
            'dailyVolume'         => [
                ['day' => '2026-08-20', 'cnt' => '40'],
                ['day' => '2026-08-21', 'cnt' => '110'],
            ],
            'currencyDist'        => [
                ['currency' => 'INR', 'cnt' => '140'],
                ['currency' => 'USD', 'cnt' => '10'],
            ],
            'durationDist'        => [
                ['bucket' => '10-15y', 'cnt' => '60'],
                ['bucket' => '20-25y', 'cnt' => '90'],
            ],
            'ambitionBuckets'     => [
                ['goal_bucket' => '1-5 Cr', 'cnt' => '80'],
                ['goal_bucket' => '5-10 Cr', 'cnt' => '70'],
            ],
            'deviceDist'          => [
                ['device' => 'mobile', 'cnt' => '100'],
                ['device' => 'desktop', 'cnt' => '50'],
            ],
            'goalModeDist'        => [
                ['mode' => 'grow', 'cnt' => '110'],
                ['mode' => 'target', 'cnt' => '40'],
            ],
            'referrerDist'        => [
                ['ref' => 'google_organic', 'cnt' => '85'],
                ['ref' => 'direct', 'cnt' => '65'],
            ],
            'studioTabDist'       => [
                ['tab' => 'city_benchmark', 'cnt' => '90'],
                ['tab' => 'milestone_roadmap', 'cnt' => '60'],
            ],
            'strategyStarterDist' => [
                ['preset' => 'first_crore', 'cnt' => '70'],
                ['preset' => 'fire_retirement', 'cnt' => '50'],
            ],
            'calcTypeBreakdown'   => [
                ['calc_type' => 'SIP', 'cnt' => '80'],
                ['calc_type' => 'Compound Interest', 'cnt' => '30'],
            ],
            'tableViewedCount'    => 113,
            'totalSIP'            => 150,
            'b2bCount'            => 3,
            'totalPdfDownloads'   => 25,
            'totalExcelDownloads' => 10,
            'totalCsvDownloads'   => 5,
            'totalExports'        => 40,
            'exportConversionRate' => 26.7,
            'inflationCount'      => 68,
            'studioFunnel'        => [
                'for_advisors_visit' => 22,
                'checkup_open' => 18,
                'checkup_sample_load' => 9,
                'checkup_cas_parse' => 6,
                'checkup_csv_load' => 3,
                'checkup_tax_excel' => 5,
                'checkup_client_pdf' => 4,
                'checkup_print_brief' => 2,
                'checkup_embed_copy' => 7,
            ],
        ];

        $viewData = $this->presenter->formatForView($stats);

        $this->assertSame(150, $viewData['totalCalculations']);
        $this->assertSame('10.5', $viewData['avgStepUpPct']);
        $this->assertSame(100, $viewData['stepUpSIP']);
        $this->assertSame(50, $viewData['flatSIP']);
        $this->assertSame('75.2', $viewData['tableViewEngagement']);
        $this->assertSame(35000000.0, $viewData['avgFinalCorpus']);
        $this->assertSame('3.45', $viewData['avgWealthMultiplier']);
        $this->assertSame('12.0', $viewData['b2bAdvisorRate']);
        $this->assertSame('45.0', $viewData['inflationRate']);
        $this->assertSame('4.2', $viewData['avgIterations']);
        $this->assertSame('82.5', $viewData['avgScrollDepth']);
        $this->assertSame(95, $viewData['avgDwellTime']);

        $this->assertStringContainsString('2026-08-20', $viewData['volumeLabels']);
        $this->assertStringContainsString('2026-08-21', $viewData['volumeLabels']);
        $this->assertSame('[40,110]', $viewData['volumeData']);
        $this->assertSame('[100,50]', $viewData['stepUpDoughnutData']);
        $this->assertStringContainsString('Mobile', $viewData['deviceLabels']);
        $this->assertStringContainsString('Desktop', $viewData['deviceLabels']);
        $this->assertSame('[100,50]', $viewData['deviceData']);
        $this->assertStringContainsString('Google Organic', $viewData['referrerLabels']);
        $this->assertSame('[85,65]', $viewData['referrerData']);
        $this->assertStringContainsString('City Benchmark', $viewData['studioTabLabels']);
        $this->assertSame('[90,60]', $viewData['studioTabData']);
        $this->assertStringContainsString('First Crore', $viewData['strategyStarterLabels']);
        $this->assertSame('[70,50]', $viewData['strategyStarterData']);
        $this->assertStringContainsString('Compound Interest', $viewData['calcTypeLabels']);
        $this->assertSame('[80,30]', $viewData['calcTypeData']);
        $this->assertSame('(3 / 25) PDFs with custom branding', $viewData['b2bRatioText']);
        $this->assertSame('(40 / 150) PDF · XLSX · CSV', $viewData['exportRatioText']);
        $this->assertSame('26.7', $viewData['exportConversionRate']);
        $this->assertSame('[22,18,9,6,3,5,6,7]', $viewData['studioFunnelData']);
        $this->assertSame('[25,3,10,5,7]', $viewData['exportFunnelData']);
        $this->assertSame(9, $viewData['funnelSummary']['totalCasLoads']);
        $this->assertSame('(9 / 18)', $viewData['funnelSummary']['casLoadRatio']);
        $this->assertSame('50.0', $viewData['funnelSummary']['casLoadRate']);
        $this->assertSame(15, $viewData['funnelSummary']['totalExcelAll']);
        $this->assertSame(9, $viewData['funnelSummary']['totalBrandedPdfs']);
        $this->assertSame(7, $viewData['funnelSummary']['checkupEmbedCopy']);
        $this->assertSame('₹3.50 Cr', $viewData['avgCorpusFormatted']);
    }

    public function testDetailedOperationalFormatting(): void
    {
        $stats = [
            'totalCalculations' => 10,
            'totalAllTime' => 1250,
            'avgSipAmount' => 15000,
            'avgSwpWithdrawal' => 125000,
            'avgFinalCorpus' => 25000000,
            'avgInterestRate' => 12.0,
            'avgDurationSIP' => 15.0,
            'avgDurationSWP' => 20.0,
            'swpAdoptionRate' => 40.0,
            'totalSWPEnabled' => 4,
            'cwvSamples' => 8,
            'cwvLcpMs' => 1850,
            'cwvCls' => 0.045,
            'cwvInpMs' => 75,
            'topLandingPaths' => [
                ['path' => '/swp-calculator', 'cnt' => 6, 'exports' => 3],
            ],
            'topReferrers' => [
                ['source' => 'https://google.com/', 'cnt' => 7],
            ],
            'currencyDist' => [
                ['currency' => 'INR', 'cnt' => 9],
            ],
            'recentActivity' => [
                [
                    'time_ist' => '02 Dec, 00:40',
                    'event_label' => 'checkup_cas_parse',
                    'landing_path' => '/portfolio-checkup',
                    'device_type' => 'desktop',
                    'referrer_category' => 'google_organic',
                    'outcome' => 'Funnel Step',
                    'kind' => 'funnel',
                ],
            ],
        ];

        $viewData = $this->presenter->formatForView($stats);

        $this->assertSame('1,250', $viewData['totalAllTime']);
        $this->assertSame('₹15,000', $viewData['avgSipFormatted']);
        $this->assertSame('₹1.25 L', $viewData['avgSwpFormatted']);
        $this->assertSame('₹2.50 Cr', $viewData['avgCorpusFormatted']);
        $this->assertSame('(4 / 10) enabled SWP', $viewData['swpRatioText']);
        $this->assertTrue($viewData['cwvLcpGood']);
        $this->assertSame('60.0', $viewData['topLandingPaths'][0]['sharePct']);
        $this->assertSame('50.0', $viewData['topLandingPaths'][0]['exportPct']);
        $this->assertSame('Checkup Cas Parse', $viewData['recentActivity'][0]['eventLabel']);
    }

    public function testJsonEncodingEscapesScriptBreakouts(): void
    {
        $stats = [
            'deviceDist' => [
                ['device' => '</script><script>alert(1)</script>', 'cnt' => 1],
            ],
        ];

        $viewData = $this->presenter->formatForView($stats);

        $this->assertStringNotContainsString('</script>', $viewData['deviceLabels']);
        $this->assertStringContainsString('\u003C', $viewData['deviceLabels']);
    }
}
