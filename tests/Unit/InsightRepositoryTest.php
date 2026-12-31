<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\InsightRepository;
use PDO;
use PHPUnit\Framework\TestCase;

class InsightRepositoryTest extends TestCase
{
    private PDO $pdo;
    private InsightRepository $repository;

    protected function setUp(): void
    {
        $this->pdo = new PDO('sqlite::memory:');
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

        $this->pdo->exec("
            CREATE TABLE user_calculations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                calc_type TEXT,
                amount REAL,
                duration INTEGER,
                step_up_pct REAL,
                currency TEXT,
                interest_rate REAL,
                sip_amount REAL,
                sip_duration INTEGER,
                sip_step_up REAL,
                swp_enabled INTEGER,
                swp_withdrawal REAL,
                swp_duration INTEGER,
                swp_step_up REAL,
                final_corpus REAL,
                total_invested REAL,
                wealth_multiplier REAL,
                goal_mode TEXT,
                device_type TEXT,
                table_viewed INTEGER,
                pdf_downloaded INTEGER,
                pdf_has_custom_name INTEGER,
                inflation_enabled INTEGER,
                interaction_count INTEGER,
                preset_clicked TEXT,
                exit_action TEXT,
                referrer TEXT,
                landing_path TEXT,
                referrer_category TEXT,
                utm_source TEXT,
                utm_medium TEXT,
                scroll_depth_pct INTEGER,
                dwell_time_seconds INTEGER,
                quick_answer_viewed INTEGER,
                faq_item_expanded TEXT,
                glossary_term_clicked TEXT,
                hud_shortcut_clicked TEXT,
                active_studio_tab TEXT,
                strategy_starter_used TEXT,
                guided_wizard_completed INTEGER,
                stress_test_scenario TEXT,
                city_benchmark_city TEXT,
                scenario_diff_saved INTEGER,
                csv_exported INTEGER,
                qr_modal_opened INTEGER,
                tax_waterfall_opened INTEGER,
                goal_pledge_created INTEGER,
                internal_hub_clicked TEXT,
                cwv_lcp_ms INTEGER,
                cwv_cls REAL,
                cwv_inp_ms INTEGER,
                connection_speed TEXT,
                viewport_bucket TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ");

        $this->repository = new InsightRepository($this->pdo);
    }

    public function testGetDashboardDataReturnsValidStructure(): void
    {
        $range = [
            'label' => '24 Hours',
            'interval' => '-1 day',
            'unit' => 'hour',
            'cte_start' => '-23 hours',
        ];

        $data = $this->repository->getDashboardData($range);

        $this->assertArrayHasKey('totalCalculations', $data);
        $this->assertArrayHasKey('avgStepUpPct', $data);
        $this->assertArrayHasKey('totalAllTime', $data);
        $this->assertArrayHasKey('calcTypeBreakdown', $data);
        $this->assertArrayHasKey('totalPdfDownloads', $data);
        $this->assertArrayHasKey('conversionRate', $data);
        $this->assertArrayHasKey('dailyVolume', $data);
        $this->assertArrayHasKey('currencyDist', $data);
        $this->assertArrayHasKey('deviceDist', $data);
        $this->assertArrayHasKey('goalModeDist', $data);
        $this->assertArrayHasKey('tableViewEngagement', $data);
        $this->assertArrayHasKey('avgFinalCorpus', $data);
        $this->assertArrayHasKey('avgWealthMultiplier', $data);
        $this->assertArrayHasKey('b2bAdvisorRate', $data);
        $this->assertArrayHasKey('inflationRate', $data);
        $this->assertArrayHasKey('avgIterations', $data);
        $this->assertArrayHasKey('referrerDist', $data);
        $this->assertArrayHasKey('studioTabDist', $data);
        $this->assertArrayHasKey('strategyStarterDist', $data);
        $this->assertArrayHasKey('avgScrollDepth', $data);
        $this->assertArrayHasKey('avgDwellTime', $data);
        $this->assertArrayHasKey('studioFunnel', $data);
        $this->assertSame(0, $data['studioFunnel']['checkup_open']);
    }

    public function testGetWeeklyCalculationCountReturnsCountOrFloor(): void
    {
        // With empty table, should return floor (2000)
        $count = $this->repository->getWeeklyCalculationCount();
        $this->assertGreaterThanOrEqual(2000, $count);

        // Insert 2500 calculations in past 2 days
        $stmt = $this->pdo->prepare("
            INSERT INTO user_calculations (calc_type, amount, duration, created_at)
            VALUES ('sip', 10000, 15, datetime('now', '-2 days'))
        ");
        for ($i = 0; $i < 2050; $i++) {
            $stmt->execute();
        }

        $countWithData = $this->repository->getWeeklyCalculationCount();
        $this->assertEquals(2050, $countWithData);
    }

    public function testConsolidatedScalarMetricsComputesAccurateAggregations(): void
    {
        $this->pdo->exec("
            INSERT INTO user_calculations (
                calc_type, amount, duration, step_up_pct, interest_rate, sip_amount,
                swp_enabled, swp_withdrawal, table_viewed, pdf_downloaded, pdf_has_custom_name,
                inflation_enabled, interaction_count, scroll_depth_pct, dwell_time_seconds,
                final_corpus, wealth_multiplier, created_at
            ) VALUES
            ('SIP', 50000, 10, 10.0, 12.0, 5000, 0, 0, 1, 1, 1, 1, 5, 80, 120, 1500000, 2.5, datetime('now', '-2 hours')),
            ('SIP', 25000, 20, 0.0, 15.0, 2500, 1, 10000, 0, 0, 0, 0, 3, 50, 60, 3500000, 3.8, datetime('now', '-3 hours')),
            ('SWP', 1000000, 15, 0.0, 8.0, 0, 1, 20000, 1, 1, 0, 0, 4, 90, 180, 2000000, 1.9, datetime('now', '-5 hours'))
        ");

        $range = [
            'label' => '24 Hours',
            'interval' => '-1 day',
            'unit' => 'hour',
            'cte_start' => '-23 hours',
        ];

        $data = $this->repository->getDashboardData($range);

        $this->assertSame(3, $data['totalCalculations']);
        $this->assertSame(10.0, $data['avgStepUpPct']);
        $this->assertSame(2, $data['totalPdfDownloads']);
        $this->assertSame(66.7, $data['conversionRate']); // 2/3 ≈ 66.7%
        $this->assertSame(2, $data['totalSIP']);
        $this->assertSame(1, $data['stepUpSIP']);
        $this->assertSame(1, $data['flatSIP']);
        $this->assertSame(50.0, $data['stepUpAdoptionRate']);
        $this->assertSame(15.0, $data['avgDurationSIP']); // (10 + 20) / 2
        $this->assertSame(15.0, $data['avgDurationSWP']);
        $this->assertEqualsWithDelta(11.6666, $data['avgInterestRate'], 0.01); // (12 + 15 + 8) / 3
        $this->assertSame(2, $data['totalSWPEnabled']);
        $this->assertSame(3750.0, $data['avgSipAmount']); // (5000 + 2500) / 2
        $this->assertSame(15000.0, $data['avgSwpWithdrawal']); // (10000 + 20000) / 2
        $this->assertSame(66.7, $data['tableViewEngagement']);
        $this->assertSame(50.0, $data['b2bAdvisorRate']); // 1 / 2
        $this->assertSame(1, $data['b2bCount']);
        $this->assertSame(2, $data['tableViewedCount']);
        $this->assertSame(1, $data['inflationCount']);
        $this->assertSame(33.3, $data['inflationRate']); // 1 / 3
        $this->assertSame(2, $data['totalExports']); // 2 PDFs
        $this->assertSame(66.7, $data['exportConversionRate']); // 2 / 3
        $this->assertSame(4.0, $data['avgIterations']); // (5 + 3 + 4) / 3
        $this->assertSame(73.3, $data['avgScrollDepth']); // (80 + 50 + 90) / 3
        $this->assertSame(120.0, $data['avgDwellTime']); // (120 + 60 + 180) / 3
    }

    public function testStudioFunnelMetricsAndExcludesNonePlaceholders(): void
    {
        $this->pdo->exec("
            CREATE TABLE studio_funnel_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_name TEXT NOT NULL,
                landing_path TEXT DEFAULT '/',
                referrer_category TEXT DEFAULT 'direct',
                device_type TEXT DEFAULT 'desktop',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ");

        $this->pdo->exec("
            INSERT INTO user_calculations (
                calc_type, amount, duration, pdf_downloaded, exit_action, csv_exported,
                active_studio_tab, strategy_starter_used, created_at
            ) VALUES
            ('SIP', 10000, 10, 0, 'excel_download', 0, 'none', 'none', datetime('now', '-1 hour')),
            ('SWP', 5000000, 20, 1, 'csv_download', 1, 'milestone_roadmap', 'first_crore', datetime('now', '-2 hours'))
        ");

        $this->pdo->exec("
            INSERT INTO studio_funnel_events (event_name, created_at) VALUES
            ('for_advisors_visit', datetime('now', '-1 hour')),
            ('checkup_open', datetime('now', '-1 hour')),
            ('checkup_cas_parse', datetime('now', '-1 hour')),
            ('checkup_tax_excel', datetime('now', '-1 hour'))
        ");

        $range = [
            'label' => '24 Hours',
            'interval' => '-1 day',
            'unit' => 'hour',
            'cte_start' => '-23 hours',
        ];

        $data = $this->repository->getDashboardData($range);

        $this->assertSame(1, $data['totalPdfDownloads']);
        $this->assertSame(1, $data['totalExcelDownloads']);
        $this->assertSame(1, $data['totalCsvDownloads']);
        $this->assertSame(3, $data['totalExports']);
        $this->assertSame(150.0, $data['exportConversionRate']);
        $this->assertSame([['tab' => 'milestone_roadmap', 'cnt' => 1]], $data['studioTabDist']);
        $this->assertSame([['preset' => 'first_crore', 'cnt' => 1]], $data['strategyStarterDist']);
        $this->assertSame(1, $data['studioFunnel']['for_advisors_visit']);
        $this->assertSame(1, $data['studioFunnel']['checkup_open']);
        $this->assertSame(1, $data['studioFunnel']['checkup_cas_parse']);
        $this->assertSame(1, $data['studioFunnel']['checkup_tax_excel']);
        $this->assertSame(0, $data['studioFunnel']['checkup_sample_load']);
        $this->assertArrayHasKey('topLandingPaths', $data);
        $this->assertArrayHasKey('recentActivity', $data);
        $this->assertCount(6, $data['recentActivity']); // 2 calc + 4 funnel
    }

    public function testDetailedOperationalMetricsAndCwv(): void
    {
        $this->pdo->exec("
            INSERT INTO user_calculations (
                calc_type, amount, duration, landing_path, pdf_downloaded,
                cwv_lcp_ms, cwv_cls, cwv_inp_ms, tax_waterfall_opened, qr_modal_opened,
                guided_wizard_completed, scenario_diff_saved, city_benchmark_city, quick_answer_viewed,
                created_at
            ) VALUES
            ('SWP', 5000000, 20, '/swp-calculator', 1, 1200, 0.02, 40, 1, 1, 1, 0, 'bengaluru', 1, datetime('now', '-1 hour')),
            ('SIP', 15000, 15, '/sip-calculator', 0, 1800, 0.04, 80, 0, 0, 0, 1, 'none', 0, datetime('now', '-2 hours'))
        ");

        $range = [
            'label' => '24 Hours',
            'interval' => '-1 day',
            'unit' => 'hour',
            'cte_start' => '-23 hours',
        ];

        $data = $this->repository->getDashboardData($range);

        $this->assertSame(1500, $data['cwvLcpMs']);
        $this->assertSame(0.03, $data['cwvCls']);
        $this->assertSame(60, $data['cwvInpMs']);
        $this->assertSame(2, $data['cwvSamples']);
        $this->assertSame([
            'taxWaterfall' => 1,
            'qrModal' => 1,
            'wizard' => 1,
            'scenarioDiff' => 1,
            'cityBenchmark' => 1,
            'quickAnswer' => 1,
        ], $data['featureAdoption']);
        $this->assertCount(2, $data['topLandingPaths']);
        $this->assertSame('/swp-calculator', $data['topLandingPaths'][0]['path']);
        $this->assertSame(1, (int) $data['topLandingPaths'][0]['exports']);
    }

    public function testNormalizesLegacyLogInsightPathFormatsTimeIstAndFiltersLcpOutliers(): void
    {
        $this->pdo->exec("
            INSERT INTO user_calculations (
                calc_type, amount, duration, landing_path, cwv_lcp_ms, created_at
            ) VALUES
            ('SWP', 50000, 20, '/log_insight', 1200, datetime('now', '-1 hour')),
            ('SWP', 60000, 20, '/', 1800, datetime('now', '-2 hours')),
            ('SIP', 10000, 10, '/sip-calculator', 3600000, datetime('now', '-3 hours'))
        ");

        $range = [
            'label' => '24 Hours',
            'interval' => '-1 day',
            'unit' => 'hour',
            'cte_start' => '-23 hours',
        ];

        $data = $this->repository->getDashboardData($range);

        $this->assertSame('/', $data['topLandingPaths'][0]['path']);
        $this->assertSame(2, (int) $data['topLandingPaths'][0]['cnt']);
        $this->assertSame('/', $data['recentActivity'][0]['landing_path']);
        $this->assertMatchesRegularExpression(
            '/^\d{2} [A-Z][a-z]{2}, \d{2}:\d{2}$/',
            (string) $data['recentActivity'][0]['time_ist']
        );
        $this->assertSame(1500, $data['cwvLcpMs']);
        $this->assertSame(2, $data['cwvSamples']);
    }
}
