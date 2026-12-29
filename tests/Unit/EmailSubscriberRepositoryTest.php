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
        $this->repository->upsertSubscriber('advisor@example.in', 'pro_pack', '/for-advisors', 'for_advisors');

        $summary = $this->repository->getSummary();

        $this->assertSame(2, $summary['total']);
        $this->assertSame(2, $summary['last30Days']);
        $this->assertSame(1, $summary['proPackTotal']);
        $this->assertCount(2, $summary['recent']);
        $byEmail = [];
        foreach ($summary['recent'] as $row) {
            $byEmail[$row['email']] = $row;
        }
        $this->assertArrayHasKey('investor@example.com', $byEmail);
        $this->assertSame('pdf', $byEmail['investor@example.com']['exportType']);
        $this->assertSame('/portfolio-checkup', $byEmail['investor@example.com']['sourcePage']);
        $this->assertSame('portfolio_checkup', $byEmail['investor@example.com']['calculatorType']);
        $this->assertArrayHasKey('advisor@example.in', $byEmail);
        $this->assertSame('pro_pack', $byEmail['advisor@example.in']['exportType']);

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
        $this->assertSame(['total' => 0, 'last30Days' => 0, 'proPackTotal' => 0, 'recent' => []], $summary);
        $this->assertSame([
            'total' => 0,
            'last30Days' => 0,
            'proPackTotal' => 0,
            'byExportType' => [],
            'bySourcePage' => [],
        ], $repo->getAggregateCounts());
    }

    public function testGetAggregateCountsExcludesEmailAddresses(): void
    {
        $this->repository->upsertSubscriber('private1@example.in', 'xlsx', '/swp-calculator', 'swp');
        $this->repository->upsertSubscriber('private2@example.in', 'pro_pack', '/for-advisors', 'for_advisors');

        $counts = $this->repository->getAggregateCounts();
        $encoded = json_encode($counts, JSON_THROW_ON_ERROR);

        $this->assertSame(2, $counts['total']);
        $this->assertSame(1, $counts['proPackTotal']);
        $this->assertSame(['xlsx' => 1, 'pro_pack' => 1], $counts['byExportType']);
        $this->assertStringNotContainsString('private1@example.in', $encoded);
        $this->assertStringNotContainsString('private2@example.in', $encoded);
    }
}
