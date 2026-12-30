<?php

declare(strict_types=1);

return new class implements \Core\Database\MigrationInterface {
    public function up(PDO $pdo, bool $silent = false): void
    {
        if (!$silent) {
            echo "Adding notes column to email_subscribers...\n";
        }

        $cols = $pdo->query("PRAGMA table_info(email_subscribers)");
        $existing = $cols !== false ? $cols->fetchAll(PDO::FETCH_COLUMN, 1) : [];

        if (!in_array('notes', $existing, true)) {
            $pdo->exec("ALTER TABLE email_subscribers ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
        }
    }
};
