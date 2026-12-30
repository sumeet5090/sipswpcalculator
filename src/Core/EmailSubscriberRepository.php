<?php

declare(strict_types=1);

namespace Core;

use PDO;

/**
 * Persists and summarizes opt-in post-export email subscribers separately from anonymous telemetry.
 */
class EmailSubscriberRepository
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    public function upsertSubscriber(
        string $email,
        string $exportType = 'xlsx',
        string $sourcePage = '/',
        string $calculatorType = '',
        string $notes = ''
    ): void {
        $normalizedEmail = mb_strtolower(trim($email), 'UTF-8');
        $cleanExportType = in_array($exportType, ['xlsx', 'pdf', 'pro_pack', 'white_label_5k'], true)
            ? $exportType
            : 'xlsx';
        $cleanSourcePage = $this->sanitizeSourcePage($sourcePage);
        $cleanCalcType = $this->sanitizeCalculatorType($calculatorType);
        $cleanNotes = $this->sanitizeNotes($notes);

        if ($this->hasNotesColumn()) {
            $stmt = $this->pdo->prepare("
                INSERT INTO email_subscribers (email, export_type, source_page, calculator_type, notes)
                VALUES (:email, :export_type, :source_page, :calculator_type, :notes)
                ON CONFLICT(email) DO UPDATE SET
                    export_type = excluded.export_type,
                    source_page = excluded.source_page,
                    calculator_type = excluded.calculator_type,
                    notes = CASE WHEN excluded.notes != '' THEN excluded.notes ELSE email_subscribers.notes END,
                    subscribe_count = email_subscribers.subscribe_count + 1,
                    updated_at = CURRENT_TIMESTAMP
            ");

            $stmt->execute([
                ':email' => $normalizedEmail,
                ':export_type' => $cleanExportType,
                ':source_page' => $cleanSourcePage,
                ':calculator_type' => $cleanCalcType,
                ':notes' => $cleanNotes,
            ]);
            return;
        }

        $stmt = $this->pdo->prepare("
            INSERT INTO email_subscribers (email, export_type, source_page, calculator_type)
            VALUES (:email, :export_type, :source_page, :calculator_type)
            ON CONFLICT(email) DO UPDATE SET
                export_type = excluded.export_type,
                source_page = excluded.source_page,
                calculator_type = excluded.calculator_type,
                subscribe_count = email_subscribers.subscribe_count + 1,
                updated_at = CURRENT_TIMESTAMP
        ");

        $stmt->execute([
            ':email' => $normalizedEmail,
            ':export_type' => $cleanExportType,
            ':source_page' => $cleanSourcePage,
            ':calculator_type' => $cleanCalcType,
        ]);
    }

    /**
     * @return array{
     *     total: int,
     *     last30Days: int,
     *     proPackTotal: int,
     *     whiteLabelTotal: int,
     *     recent: list<array{email: string, exportType: string, sourcePage: string, calculatorType: string, notes: string, updatedAt: string}>
     * }
     */
    public function getSummary(int $recentLimit = 25): array
    {
        $empty = [
            'total' => 0,
            'last30Days' => 0,
            'proPackTotal' => 0,
            'whiteLabelTotal' => 0,
            'recent' => [],
        ];

        $hasTable = $this->pdo->query(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'email_subscribers'"
        );
        if ($hasTable === false || $hasTable->fetchColumn() === false) {
            return $empty;
        }

        $totalStmt = $this->pdo->query("SELECT COUNT(*) FROM email_subscribers");
        $total = $totalStmt !== false ? (int) $totalStmt->fetchColumn() : 0;

        $last30Stmt = $this->pdo->query(
            "SELECT COUNT(*) FROM email_subscribers WHERE created_at >= datetime('now', '-30 days')"
        );
        $last30Days = $last30Stmt !== false ? (int) $last30Stmt->fetchColumn() : 0;

        $proPackStmt = $this->pdo->query(
            "SELECT COUNT(*) FROM email_subscribers WHERE export_type = 'pro_pack'"
        );
        $proPackTotal = $proPackStmt !== false ? (int) $proPackStmt->fetchColumn() : 0;

        $whiteLabelStmt = $this->pdo->query(
            "SELECT COUNT(*) FROM email_subscribers WHERE export_type = 'white_label_5k'"
        );
        $whiteLabelTotal = $whiteLabelStmt !== false ? (int) $whiteLabelStmt->fetchColumn() : 0;

        $limit = max(1, min(100, $recentLimit));
        $notesSelect = $this->hasNotesColumn() ? "COALESCE(notes, '') AS notes" : "'' AS notes";
        $stmt = $this->pdo->prepare("
            SELECT email, export_type, source_page, calculator_type, {$notesSelect}, updated_at
            FROM email_subscribers
            ORDER BY updated_at DESC, id DESC
            LIMIT :limit
        ");
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();

        $recent = [];
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            if (!is_array($row)) {
                continue;
            }
            $recent[] = [
                'email' => (string) ($row['email'] ?? ''),
                'exportType' => (string) ($row['export_type'] ?? 'xlsx'),
                'sourcePage' => (string) ($row['source_page'] ?? '/'),
                'calculatorType' => (string) ($row['calculator_type'] ?? ''),
                'notes' => (string) ($row['notes'] ?? ''),
                'updatedAt' => (string) ($row['updated_at'] ?? ''),
            ];
        }

        return [
            'total' => $total,
            'last30Days' => $last30Days,
            'proPackTotal' => $proPackTotal,
            'whiteLabelTotal' => $whiteLabelTotal,
            'recent' => $recent,
        ];
    }

    /**
     * Return strictly zero-PII subscriber aggregate counts and source breakdowns.
     *
     * @return array{
     *     total: int,
     *     last30Days: int,
     *     proPackTotal: int,
     *     whiteLabelTotal: int,
     *     byExportType: array<string, int>,
     *     bySourcePage: list<array{sourcePage: string, count: int}>
     * }
     */
    public function getAggregateCounts(): array
    {
        $empty = [
            'total' => 0,
            'last30Days' => 0,
            'proPackTotal' => 0,
            'whiteLabelTotal' => 0,
            'byExportType' => [],
            'bySourcePage' => [],
        ];

        $hasTable = $this->pdo->query(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'email_subscribers'"
        );
        if ($hasTable === false || $hasTable->fetchColumn() === false) {
            return $empty;
        }

        $totalStmt = $this->pdo->query("SELECT COUNT(*) FROM email_subscribers");
        $total = $totalStmt !== false ? (int) $totalStmt->fetchColumn() : 0;

        $last30Stmt = $this->pdo->query(
            "SELECT COUNT(*) FROM email_subscribers WHERE created_at >= datetime('now', '-30 days')"
        );
        $last30Days = $last30Stmt !== false ? (int) $last30Stmt->fetchColumn() : 0;

        $proPackStmt = $this->pdo->query(
            "SELECT COUNT(*) FROM email_subscribers WHERE export_type = 'pro_pack'"
        );
        $proPackTotal = $proPackStmt !== false ? (int) $proPackStmt->fetchColumn() : 0;

        $whiteLabelStmt = $this->pdo->query(
            "SELECT COUNT(*) FROM email_subscribers WHERE export_type = 'white_label_5k'"
        );
        $whiteLabelTotal = $whiteLabelStmt !== false ? (int) $whiteLabelStmt->fetchColumn() : 0;

        $byExportType = [];
        $typeStmt = $this->pdo->query(
            "SELECT export_type, COUNT(*) AS cnt FROM email_subscribers GROUP BY export_type ORDER BY cnt DESC, export_type ASC"
        );
        if ($typeStmt !== false) {
            while ($row = $typeStmt->fetch(PDO::FETCH_ASSOC)) {
                if (!is_array($row)) {
                    continue;
                }
                $key = (string) ($row['export_type'] ?? 'xlsx');
                $byExportType[$key] = (int) ($row['cnt'] ?? 0);
            }
        }

        $bySourcePage = [];
        $pageStmt = $this->pdo->query(
            "SELECT source_page, COUNT(*) AS cnt FROM email_subscribers GROUP BY source_page ORDER BY cnt DESC LIMIT 10"
        );
        if ($pageStmt !== false) {
            while ($row = $pageStmt->fetch(PDO::FETCH_ASSOC)) {
                if (!is_array($row)) {
                    continue;
                }
                $bySourcePage[] = [
                    'sourcePage' => (string) ($row['source_page'] ?? '/'),
                    'count' => (int) ($row['cnt'] ?? 0),
                ];
            }
        }

        return [
            'total' => $total,
            'last30Days' => $last30Days,
            'proPackTotal' => $proPackTotal,
            'whiteLabelTotal' => $whiteLabelTotal,
            'byExportType' => $byExportType,
            'bySourcePage' => $bySourcePage,
        ];
    }

    private function hasNotesColumn(): bool
    {
        $stmt = $this->pdo->query("PRAGMA table_info(email_subscribers)");
        if ($stmt === false) {
            return false;
        }
        $columns = $stmt->fetchAll(PDO::FETCH_COLUMN, 1);
        return in_array('notes', $columns, true);
    }

    private function sanitizeNotes(string $notes): string
    {
        $collapsed = preg_replace('/\s+/', ' ', trim($notes)) ?? '';
        return mb_substr($collapsed, 0, 160, 'UTF-8');
    }

    private function sanitizeSourcePage(string $sourcePage): string
    {
        $trimmed = trim($sourcePage);
        $path = parse_url($trimmed, PHP_URL_PATH);
        if (!is_string($path) || $path === '') {
            return '/';
        }
        $normalized = '/' . ltrim($path, '/');
        return mb_substr($normalized, 0, 120, 'UTF-8');
    }

    private function sanitizeCalculatorType(string $calculatorType): string
    {
        $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', trim($calculatorType)) ?? '';
        return mb_substr($clean, 0, 64, 'UTF-8');
    }
}
