<?php

declare(strict_types=1);

return new class implements \Core\Database\MigrationInterface {
    public function up(PDO $pdo, bool $silent = false): void
    {
        if (!$silent) {
            echo "Creating demand_signals table...\n";
        }

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS demand_signals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                capability_key TEXT DEFAULT 'none',
                sample_profile TEXT DEFAULT 'live',
                share_channel TEXT DEFAULT 'none',
                calc_mode TEXT DEFAULT 'swp',
                landing_path TEXT DEFAULT '/',
                corpus_bucket TEXT DEFAULT 'unknown',
                plan_assumption TEXT DEFAULT 'regular',
                device_type TEXT DEFAULT 'desktop',
                referrer_category TEXT DEFAULT 'direct',
                feedback_note TEXT DEFAULT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ");

        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_demand_created_at ON demand_signals(created_at)");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_demand_event_cap ON demand_signals(event_type, capability_key)");
    }
};
