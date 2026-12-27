<?php

declare(strict_types=1);

return new class implements \Core\Database\MigrationInterface {
    public function up(PDO $pdo, bool $silent = false): void
    {
        if (!$silent) {
            echo "Creating email_subscribers table...\n";
        }

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS email_subscribers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE,
                export_type TEXT NOT NULL DEFAULT 'xlsx',
                source_page TEXT NOT NULL DEFAULT '/',
                calculator_type TEXT NOT NULL DEFAULT '',
                subscribe_count INTEGER NOT NULL DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ");

        $pdo->exec(
            "CREATE INDEX IF NOT EXISTS idx_email_subscribers_created_at ON email_subscribers(created_at)"
        );
    }
};
