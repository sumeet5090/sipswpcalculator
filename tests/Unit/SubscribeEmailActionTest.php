<?php

declare(strict_types=1);

namespace Tests\Unit;

use Controllers\SubscribeEmailAction;
use Core\EmailSubscriberRepository;
use Core\Http\Request;
use PDO;
use PHPUnit\Framework\TestCase;

class SubscribeEmailActionTest extends TestCase
{
    private EmailSubscriberRepository $repository;
    private SubscribeEmailAction $action;

    protected function setUp(): void
    {
        $pdo = new PDO('sqlite::memory:');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $migration = require __DIR__ . '/../../database/migrations/20261227_008_create_email_subscribers_table.php';
        $migration->up($pdo, true);
        $notesMigration = require __DIR__ . '/../../database/migrations/20261230_009_add_subscriber_notes.php';
        $notesMigration->up($pdo, true);

        $this->repository = new EmailSubscriberRepository($pdo);
        $this->action = new SubscribeEmailAction($this->repository);
    }

    public function testRejectsNonPostRequests(): void
    {
        $response = ($this->action)(new Request([], [], ['REQUEST_METHOD' => 'GET']));
        $this->assertSame(405, $response->getStatusCode());
    }

    public function testRejectsInvalidEmailWith422(): void
    {
        $raw = json_encode(['email' => 'not-an-email', 'export_type' => 'xlsx'], JSON_THROW_ON_ERROR);
        $response = ($this->action)(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], $raw));

        $this->assertSame(422, $response->getStatusCode());
        $this->assertSame(0, $this->repository->getSummary()['total']);
    }

    public function testStoresValidSubscriberAndReturns200(): void
    {
        $raw = json_encode([
            'email' => 'advisor@example.in',
            'export_type' => 'pdf',
            'source_page' => '/swp-calculator',
            'calculator_type' => 'swp',
        ], JSON_THROW_ON_ERROR);

        $response = ($this->action)(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], $raw));

        $this->assertSame(200, $response->getStatusCode());
        $decoded = json_decode($response->getContent(), true);
        $this->assertIsArray($decoded);
        $this->assertTrue($decoded['ok']);

        $summary = $this->repository->getSummary();
        $this->assertSame(1, $summary['total']);
        $this->assertSame('advisor@example.in', $summary['recent'][0]['email']);
        $this->assertSame('pdf', $summary['recent'][0]['exportType']);
    }

    public function testStoresProPackWaitlistWithTailoredMessage(): void
    {
        $raw = json_encode([
            'email' => 'ca.firm@example.in',
            'export_type' => 'pro_pack',
            'source_page' => '/for-advisors',
            'calculator_type' => 'for_advisors',
        ], JSON_THROW_ON_ERROR);

        $response = ($this->action)(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], $raw));

        $this->assertSame(200, $response->getStatusCode());
        $decoded = json_decode($response->getContent(), true);
        $this->assertIsArray($decoded);
        $this->assertTrue($decoded['ok']);
        $this->assertStringContainsString('Advisor Pack waitlist', (string) ($decoded['message'] ?? ''));

        $summary = $this->repository->getSummary();
        $this->assertSame(1, $summary['proPackTotal']);
    }

    public function testStoresWhiteLabelSetupRequestWithFirmNotes(): void
    {
        $raw = json_encode([
            'email' => 'partner@apexmfd.in',
            'export_type' => 'white_label_5k',
            'source_page' => '/for-advisors',
            'calculator_type' => 'white_label_5k',
            'notes' => 'Apex MFD • apexmfd.in',
        ], JSON_THROW_ON_ERROR);

        $response = ($this->action)(new Request([], [], ['REQUEST_METHOD' => 'POST'], [], $raw));

        $this->assertSame(200, $response->getStatusCode());
        $decoded = json_decode($response->getContent(), true);
        $this->assertIsArray($decoded);
        $this->assertTrue($decoded['ok']);
        $this->assertStringContainsString('sample PDF', (string) ($decoded['message'] ?? ''));

        $summary = $this->repository->getSummary();
        $this->assertSame(1, $summary['whiteLabelTotal']);
        $this->assertSame('Apex MFD • apexmfd.in', $summary['recent'][0]['notes']);
    }
}
