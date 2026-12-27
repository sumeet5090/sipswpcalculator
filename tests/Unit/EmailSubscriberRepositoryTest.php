<?php

declare(strict_types=1);

namespace Tests\Unit;

use Core\EmailSubscriberRepository;
use PDO;
use PHPUnit\Framework\TestCase;

class EmailSubscriberRepositoryTest extends TestCase
{
    private PDO $pdo;
    private EmailSubscriberRepository $repository;

    protected function setUp(): void
    {
        $this->pdo = new PDO('sqlite::memory:');
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $migration = require __DIR__ . '/../../database/migrations/20261227_008_create_email_subscribers_table.php';
        $migration->up($this->pdo, true);

        $this->repository = new EmailSubscriberRepository($this->pdo);
    }

    public function testUpsertNormalizesAndDeduplicatesSubscribers(): void
    {
        $this->repository->upsertSubscriber('  Investor@Example.COM ', 'xlsx', '/swp-calculator?corpus=100', 'swp');
        $this->repository->upsertSubscriber('investor@example.com', 'pdf', '/portfolio-checkup', 'portfolio_checkup');

        $summary = $this->repository->getSummary();

        $this->assertSame(1, $summary['total']);
        $this->assertSame(1, $summary['last30Days']);
        $this->assertCount(1, $summary['recent']);
        $this->assertSame('investor@example.com', $summary['recent'][0]['email']);
        $this->assertSame('pdf', $summary['recent'][0]['exportType']);
        $this->assertSame('/portfolio-checkup', $summary['recent'][0]['sourcePage']);
        $this->assertSame('portfolio_checkup', $summary['recent'][0]['calculatorType']);

        $stmt = $this->pdo->query("SELECT subscribe_count FROM email_subscribers WHERE email = 'investor@example.com'");
        $this->assertInstanceOf(\PDOStatement::class, $stmt);
        $count = (int) $stmt->fetchColumn();
        $this->assertSame(2, $count);
    }

    public function testGetSummaryHandlesMissingTableGracefully(): void
    {
        $emptyPdo = new PDO('sqlite::memory:');
        $repo = new EmailSubscriberRepository($emptyPdo);

        $summary = $repo->getSummary();
        $this->assertSame(['total' => 0, 'last30Days' => 0, 'recent' => []], $summary);
    }
}
