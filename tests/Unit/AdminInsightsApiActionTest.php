<?php

declare(strict_types=1);

namespace Tests\Unit;

use Controllers\AdminInsightsApiAction;
use Core\AdminDashboardPresenter;
use Core\EmailSubscriberRepository;
use Core\Http\Request;
use Core\InsightRepository;
use PDO;
use PHPUnit\Framework\TestCase;

class AdminInsightsApiActionTest extends TestCase
{
    private PDO $pdo;
    private InsightRepository $insightRepo;
    private AdminDashboardPresenter $presenter;
    private EmailSubscriberRepository $subscriberRepo;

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
                country_code TEXT,
                pdf_downloaded INTEGER,
                referrer TEXT,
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
                pdf_has_custom_name INTEGER,
                inflation_enabled INTEGER,
                interaction_count INTEGER,
                preset_clicked TEXT,
                exit_action TEXT,
                landing_path TEXT,
                referrer_category TEXT,
                utm_source TEXT,
                utm_medium TEXT,
                scroll_depth_pct INTEGER,
                dwell_time_seconds INTEGER,
                csv_exported INTEGER,
                cwv_lcp_ms INTEGER,
                cwv_cls REAL,
                cwv_inp_ms INTEGER,
                tax_waterfall_opened INTEGER,
                qr_modal_opened INTEGER,
                guided_wizard_completed INTEGER,
                scenario_diff_saved INTEGER,
                city_benchmark_city TEXT,
                quick_answer_viewed INTEGER,
                active_studio_tab TEXT,
                strategy_starter_used TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ");

        $funnelMigration = require __DIR__ . '/../../database/migrations/20261201_007_create_studio_funnel_events_table.php';
        $funnelMigration->up($this->pdo, true);

        $subMigration = require __DIR__ . '/../../database/migrations/20261227_008_create_email_subscribers_table.php';
        $subMigration->up($this->pdo, true);
        $notesMigration = require __DIR__ . '/../../database/migrations/20261230_009_add_subscriber_notes.php';
        $notesMigration->up($this->pdo, true);

        $this->pdo->exec("
            INSERT INTO user_calculations (
                calc_type, amount, duration, step_up_pct, currency, country_code,
                pdf_downloaded, interest_rate, sip_amount, final_corpus, total_invested,
                wealth_multiplier, goal_mode, device_type, landing_path, exit_action
            ) VALUES (
                'SIP', 10000, 15, 10, 'INR', 'IN',
                0, 12, 10000, 5045760, 1800000,
                2.8, 'sip', 'mobile', '/sip-calculator', 'excel_download'
            )
        ");

        $this->insightRepo = new InsightRepository($this->pdo);
        $this->presenter = new AdminDashboardPresenter();
        $this->subscriberRepo = new EmailSubscriberRepository($this->pdo);
        $this->subscriberRepo->upsertSubscriber('secret-user@example.in', 'pro_pack', '/for-advisors', 'for_advisors');
        $this->subscriberRepo->upsertSubscriber('secret-mfd@example.in', 'white_label_5k', '/for-advisors', 'white_label_5k', 'Secret Firm +91 98000');
    }

    public function testRejectsNonGetRequestsWith405(): void
    {
        $action = new AdminInsightsApiAction($this->insightRepo, $this->presenter, $this->subscriberRepo, 'test-token-123');
        $response = $action(new Request([], [], ['REQUEST_METHOD' => 'POST']));

        $this->assertSame(405, $response->getStatusCode());
    }

    public function testFailsClosedWith503WhenTokenNotConfigured(): void
    {
        $action = new AdminInsightsApiAction($this->insightRepo, $this->presenter, $this->subscriberRepo, '');
        $response = $action(new Request([], [], ['REQUEST_METHOD' => 'GET']));

        $this->assertSame(503, $response->getStatusCode());
    }

    public function testRejectsMissingOrInvalidTokenWith401(): void
    {
        $action = new AdminInsightsApiAction($this->insightRepo, $this->presenter, $this->subscriberRepo, 'valid-secret-token');

        $missingResp = $action(new Request([], [], ['REQUEST_METHOD' => 'GET']));
        $this->assertSame(401, $missingResp->getStatusCode());

        $wrongResp = $action(new Request([], [], [
            'REQUEST_METHOD' => 'GET',
            'HTTP_AUTHORIZATION' => 'Bearer wrong-token',
        ]));
        $this->assertSame(401, $wrongResp->getStatusCode());
    }

    public function testReturns400ForUnknownRange(): void
    {
        $action = new AdminInsightsApiAction($this->insightRepo, $this->presenter, $this->subscriberRepo, 'valid-secret-token');
        $response = $action(new Request(['range' => '99y'], [], [
            'REQUEST_METHOD' => 'GET',
            'HTTP_AUTHORIZATION' => 'Bearer valid-secret-token',
        ]));

        $this->assertSame(400, $response->getStatusCode());
    }

    public function testReturnsZeroPiiSummaryWithValidBearerToken(): void
    {
        $action = new AdminInsightsApiAction($this->insightRepo, $this->presenter, $this->subscriberRepo, 'valid-secret-token');
        $response = $action(new Request(['range' => '1m'], [], [
            'REQUEST_METHOD' => 'GET',
            'HTTP_AUTHORIZATION' => 'Bearer valid-secret-token',
        ]));

        $this->assertSame(200, $response->getStatusCode());
        $body = $response->getContent();
        $this->assertStringNotContainsString('secret-user@example.in', $body);
        $this->assertStringNotContainsString('secret-mfd@example.in', $body);
        $this->assertStringNotContainsString('Secret Firm', $body);

        $decoded = json_decode($body, true);
        $this->assertIsArray($decoded);
        $this->assertTrue($decoded['ok']);
        $this->assertSame(1, $decoded['overview']['totalCalculations']);
        $this->assertSame(2, $decoded['subscribers']['total']);
        $this->assertSame(1, $decoded['subscribers']['proPackTotal']);
        $this->assertSame(1, $decoded['subscribers']['whiteLabelTotal']);
        $this->assertSame(['pro_pack' => 1, 'white_label_5k' => 1], $decoded['subscribers']['byExportType']);
    }
}
