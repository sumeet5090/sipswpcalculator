<?php

declare(strict_types=1);

namespace Tests\Unit;

use PDO;
use PHPUnit\Framework\TestCase;
use Services\TelemetryPruningService;

class TelemetryPruningServiceTest extends TestCase
{
    private PDO $pdo;

    protected function setUp(): void
    {
        $this->pdo = new PDO('sqlite::memory:');
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->pdo->exec("
            CREATE TABLE user_calculations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT
            )
        ");
    }

    public function testPrunesExpiredRecordsCorrectly(): void
    {
        // Insert expired record (> 180 days old)
        $this->pdo->exec("INSERT INTO user_calculations (created_at) VALUES (datetime('now', '-200 days'))");
        // Insert recent record (< 180 days old)
        $this->pdo->exec("INSERT INTO user_calculations (created_at) VALUES (datetime('now', '-10 days'))");

        $service = new TelemetryPruningService($this->pdo, 180);
        $pruned = $service->pruneExpiredRecords();

        $this->assertSame(1, $pruned);

        $countStmt = $this->pdo->query("SELECT COUNT(*) FROM user_calculations");
        $this->assertInstanceOf(\PDOStatement::class, $countStmt);
        $remaining = (int) $countStmt->fetchColumn();
        $this->assertSame(1, $remaining);
    }

    public function testPrunesExpiredStudioFunnelEventsWhenTableExists(): void
    {
        $this->pdo->exec("
            CREATE TABLE studio_funnel_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_name TEXT NOT NULL,
                created_at TEXT
            )
        ");

        $this->pdo->exec("INSERT INTO user_calculations (created_at) VALUES (datetime('now', '-200 days'))");
        $this->pdo->exec(
            "INSERT INTO studio_funnel_events (event_name, created_at) VALUES ('checkup_open', datetime('now', '-210 days'))"
        );
        $this->pdo->exec(
            "INSERT INTO studio_funnel_events (event_name, created_at) VALUES ('checkup_cas_parse', datetime('now', '-2 days'))"
        );

        $service = new TelemetryPruningService($this->pdo, 180);
        $pruned = $service->pruneExpiredRecords();

        $this->assertSame(2, $pruned);

        $funnelStmt = $this->pdo->query("SELECT COUNT(*) FROM studio_funnel_events");
        $this->assertInstanceOf(\PDOStatement::class, $funnelStmt);
        $this->assertSame(1, (int) $funnelStmt->fetchColumn());
    }
}
