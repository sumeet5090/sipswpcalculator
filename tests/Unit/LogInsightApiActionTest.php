<?php

declare(strict_types=1);

namespace Tests\Unit;

use Controllers\LogInsightApiAction;
use Core\AdminAuthService;
use Core\AnonymizedInsightLogger;
use Core\Http\Request;
use PDO;
use PHPUnit\Framework\TestCase;
use Services\SessionManager;

class LogInsightApiActionTest extends TestCase
{
    private PDO $pdo;
    private AnonymizedInsightLogger $logger;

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

        $this->logger = new AnonymizedInsightLogger($this->pdo);
    }

    public function testMethodNotAllowedForGetRequest(): void
    {
        $action = new LogInsightApiAction($this->logger);
        $request = new Request([], [], ['REQUEST_METHOD' => 'GET']);

        $response = $action($request);

        $this->assertSame(405, $response->getStatusCode());
    }

    public function testPayloadTooLargeReturns413(): void
    {
        $action = new LogInsightApiAction($this->logger);
        $hugeBody = json_encode(['data' => str_repeat('X', 70000)]);
        $request = new Request([], [], ['REQUEST_METHOD' => 'POST'], [], (string) $hugeBody);

        $response = $action($request);

        $this->assertSame(413, $response->getStatusCode());
    }

    public function testInvalidPayloadMissingRequiredFieldsReturns400(): void
    {
        $action = new LogInsightApiAction($this->logger);
        $body = json_encode(['currency' => 'INR']); // Missing calc_type, amount, duration
        $request = new Request([], [], ['REQUEST_METHOD' => 'POST'], [], (string) $body);

        $response = $action($request);

        $this->assertSame(400, $response->getStatusCode());
    }

    public function testValidPostRequestReturns204AndPersistsRecord(): void
    {
        $action = new LogInsightApiAction($this->logger);
        $body = json_encode([
            'calc_type' => 'SIP',
            'amount' => 5000,
            'duration' => 10,
            'step_up_pct' => 5,
            'currency' => 'INR',
        ]);
        $request = new Request([], [], ['REQUEST_METHOD' => 'POST', 'REMOTE_ADDR' => '1.2.3.4'], [], (string) $body);

        $response = $action($request);

        $this->assertSame(204, $response->getStatusCode());

        $stmt = $this->pdo->query("SELECT COUNT(*) FROM user_calculations");
        $this->assertInstanceOf(\PDOStatement::class, $stmt);
        $this->assertSame(1, (int) $stmt->fetchColumn());
    }

    public function testInvalidFunnelEventReturns400(): void
    {
        $action = new LogInsightApiAction($this->logger);
        $body = json_encode(['funnel_event' => 'arbitrary_unlisted_event']);
        $request = new Request([], [], ['REQUEST_METHOD' => 'POST'], [], (string) $body);

        $response = $action($request);

        $this->assertSame(400, $response->getStatusCode());
    }

    public function testValidFunnelEventPersistsToFunnelTableOnly(): void
    {
        $action = new LogInsightApiAction($this->logger);
        $body = json_encode([
            'funnel_event' => 'checkup_cas_parse',
            'landing_path' => '/portfolio-checkup',
            'referrer_category' => 'google_organic',
            'device_type' => 'mobile',
        ]);
        $request = new Request([], [], ['REQUEST_METHOD' => 'POST'], [], (string) $body);

        $response = $action($request);

        $this->assertSame(204, $response->getStatusCode());

        $calcCount = $this->pdo->query("SELECT COUNT(*) FROM user_calculations");
        $this->assertInstanceOf(\PDOStatement::class, $calcCount);
        $this->assertSame(0, (int) $calcCount->fetchColumn());

        $funnelStmt = $this->pdo->query("SELECT event_name, landing_path, referrer_category, device_type FROM studio_funnel_events");
        $this->assertInstanceOf(\PDOStatement::class, $funnelStmt);
        $row = $funnelStmt->fetch();
        $this->assertSame([
            'event_name' => 'checkup_cas_parse',
            'landing_path' => '/portfolio-checkup',
            'referrer_category' => 'google_organic',
            'device_type' => 'mobile',
        ], $row);
    }

    public function testSkipsLoggingWhenAdminSessionIsAuthenticated(): void
    {
        $sessionManager = new SessionManager();
        $authService = new AdminAuthService($sessionManager, 'secret_pass');
        $authService->login('secret_pass');

        try {
            $action = new LogInsightApiAction($this->logger, $authService);
            $calcBody = (string) json_encode([
                'calc_type' => 'SIP',
                'amount' => 10000,
                'duration' => 15,
            ]);
            $funnelBody = (string) json_encode(['funnel_event' => 'checkup_open']);

            $calcResponse = $action(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], $calcBody));
            $funnelResponse = $action(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], $funnelBody));

            $this->assertSame(204, $calcResponse->getStatusCode());
            $this->assertSame(204, $funnelResponse->getStatusCode());

            $calcCount = $this->pdo->query("SELECT COUNT(*) FROM user_calculations");
            $funnelCount = $this->pdo->query("SELECT COUNT(*) FROM studio_funnel_events");
            $this->assertInstanceOf(\PDOStatement::class, $calcCount);
            $this->assertInstanceOf(\PDOStatement::class, $funnelCount);
            $this->assertSame(0, (int) $calcCount->fetchColumn());
            $this->assertSame(0, (int) $funnelCount->fetchColumn());
        } finally {
            $authService->logout();
        }
    }

    public function testSkipsLoggingWhenPersistentOptOutCookieIsPresent(): void
    {
        $sessionManager = new SessionManager();
        $authService = new AdminAuthService($sessionManager, 'secret_pass');
        $action = new LogInsightApiAction($this->logger, $authService);

        $body = (string) json_encode([
            'calc_type' => 'SIP',
            'amount' => 15000,
            'duration' => 10,
        ]);
        $request = new Request(
            [],
            [],
            ['REQUEST_METHOD' => 'POST'],
            [],
            $body,
            [AdminAuthService::TELEMETRY_OPT_OUT_COOKIE => '1']
        );

        $response = $action($request);
        $this->assertSame(204, $response->getStatusCode());

        $calcCount = $this->pdo->query("SELECT COUNT(*) FROM user_calculations");
        $this->assertInstanceOf(\PDOStatement::class, $calcCount);
        $this->assertSame(0, (int) $calcCount->fetchColumn());
    }
}
