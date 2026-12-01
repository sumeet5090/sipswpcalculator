<?php

declare(strict_types=1);

return new class implements \Core\Database\MigrationInterface {
    public function up(PDO $pdo, bool $silent = false): void
    {
        if (!$silent) {
            echo "Creating studio_funnel_events table...\n";
        }

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS studio_funnel_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_name TEXT NOT NULL,
                landing_path TEXT DEFAULT '/',
                referrer_category TEXT DEFAULT 'direct',
                device_type TEXT DEFAULT 'desktop',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ");

        $pdo->exec(
            "CREATE INDEX IF NOT EXISTS idx_studio_funnel_created_event ON studio_funnel_events(created_at, event_name)"
        );
    }
};
