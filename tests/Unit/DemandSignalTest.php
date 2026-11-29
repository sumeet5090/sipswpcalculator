<?php

declare(strict_types=1);

namespace Tests\Unit;

use Controllers\LogDemandSignalApiAction;
use Core\AnonymizedDemandLogger;
use Core\DatabaseMigrator;
use Core\DemandSignalPayload;
use Core\Http\Request;
use Core\InsightRepository;
use PDO;
use PHPUnit\Framework\TestCase;
use Services\TelemetryPruningService;

final class DemandSignalTest extends TestCase
{
    private PDO $pdo;

    protected function setUp(): void
    {
        $this->pdo = new PDO('sqlite::memory:');
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

        $migrator = new DatabaseMigrator($this->pdo, __DIR__ . '/../../database/migrations');
        ob_start();
        try {
            $migrator->migrate();
        } finally {
            ob_end_clean();
        }
    }

    public function testFeedbackNoteScrubsEmailsPhonesAndPan(): void
    {
        $raw = 'Please contact test.user@example.com or +91 98200 12345 for PAN ABCDE1234F on <b>CAS</b>';
        $clean = DemandSignalPayload::sanitizeFeedbackNote($raw);

        $this->assertNotNull($clean);
        $this->assertStringNotContainsString('test.user@example.com', $clean);
        $this->assertStringNotContainsString('98200 12345', $clean);
        $this->assertStringNotContainsString('ABCDE1234F', $clean);
        $this->assertStringNotContainsString('<b>', $clean);
        $this->assertStringContainsString('[redacted-email]', $clean);
        $this->assertStringContainsString('[redacted-phone]', $clean);
        $this->assertStringContainsString('[redacted-id]', $clean);
    }

    public function testPayloadWhitelistsInvalidValuesSafely(): void
    {
        $payload = DemandSignalPayload::fromArray([
            'event_type' => 'capability_vote',
            'capability_key' => 'evil_sql_injection',
            'sample_profile' => 'unknown_sample',
            'share_channel' => 'telegram_spam',
            'corpus_bucket' => 'exact_9999999',
            'plan_assumption' => 'commission_free',
            'device_type' => 'smartwatch',
        ]);

        $this->assertSame('capability_vote', $payload->eventType);
        $this->assertSame('none', $payload->capabilityKey);
        $this->assertSame('live', $payload->sampleProfile);
        $this->assertSame('none', $payload->shareChannel);
        $this->assertSame('unknown', $payload->corpusBucket);
        $this->assertSame('regular', $payload->planAssumption);
        $this->assertSame('desktop', $payload->deviceType);
    }

    public function testApiActionRejectsInvalidMethodSizeAndEvent(): void
    {
        $logger = new AnonymizedDemandLogger($this->pdo);
        $action = new LogDemandSignalApiAction($logger);

        $getResp = $action(new Request([], [], ['REQUEST_METHOD' => 'GET']));
        $this->assertSame(405, $getResp->getStatusCode());

        $hugeBody = json_encode(['event_type' => 'modal_opened', 'feedback_note' => str_repeat('A', 20000)]);
        $hugeResp = $action(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], (string) $hugeBody));
        $this->assertSame(413, $hugeResp->getStatusCode());

        $badResp = $action(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], (string) json_encode(['event_type' => 'invalid_event'])));
        $this->assertSame(400, $badResp->getStatusCode());
    }

    public function testApiActionLogsAndAggregatesInInsightRepository(): void
    {
        $logger = new AnonymizedDemandLogger($this->pdo);
        $action = new LogDemandSignalApiAction($logger);

        $events = [
            ['event_type' => 'modal_opened', 'landing_path' => '/swp-calculator', 'corpus_bucket' => '75l_2cr'],
            ['event_type' => 'capability_vote', 'capability_key' => 'cas_xray', 'corpus_bucket' => '75l_2cr'],
            ['event_type' => 'capability_vote', 'capability_key' => 'itr_harvest_excel', 'corpus_bucket' => '25l_75l'],
            ['event_type' => 'share_clicked', 'share_channel' => 'whatsapp', 'corpus_bucket' => '75l_2cr'],
            ['event_type' => 'feedback_submitted', 'capability_key' => 'cas_xray', 'feedback_note' => 'Need CAMS FIFO switch export'],
        ];

        foreach ($events as $event) {
            $request = new Request([], [], ['REQUEST_METHOD' => 'POST'], [], (string) json_encode($event));
            $resp = $action($request);
            $this->assertSame(204, $resp->getStatusCode());
        }

        $repo = new InsightRepository($this->pdo);
        $dashboard = $repo->getDashboardData([
            'interval' => '-30 days',
            'unit' => 'day',
            'cte_start' => '-29 days',
        ]);

        $this->assertSame(1, $dashboard['demandModalOpens']);
        $this->assertSame(2, $dashboard['demandVotesTotal']);
        $this->assertSame(1, $dashboard['demandSharesTotal']);
        $this->assertSame(100.0, $dashboard['demandShareRate']);
        $this->assertCount(2, $dashboard['demandCapabilityDist']);
        $this->assertCount(1, $dashboard['demandShareChannelDist']);
        $this->assertCount(1, $dashboard['demandRecentNotes']);
        $this->assertSame('Need CAMS FIFO switch export', $dashboard['demandRecentNotes'][0]['feedback_note']);
    }

    public function testPruningRemovesExpiredDemandSignals(): void
    {
        $this->pdo->exec("INSERT INTO demand_signals (event_type, created_at) VALUES ('modal_opened', datetime('now', '-200 days'))");
        $this->pdo->exec("INSERT INTO demand_signals (event_type, created_at) VALUES ('modal_opened', datetime('now', '-5 days'))");

        $pruner = new TelemetryPruningService($this->pdo, 180);
        $deleted = $pruner->pruneExpiredRecords();

        $this->assertSame(1, $deleted);
        $stmt = $this->pdo->query("SELECT COUNT(*) FROM demand_signals");
        $this->assertInstanceOf(\PDOStatement::class, $stmt);
        $this->assertSame(1, (int) $stmt->fetchColumn());
    }
}
