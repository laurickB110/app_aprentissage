import type { SQLiteDatabase } from 'expo-sqlite';

type SchemaVersionRow = {
  user_version: number;
};

const migrations = [
  async (db: SQLiteDatabase) => {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS decks (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY NOT NULL,
        deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        front TEXT NOT NULL,
        back TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        source_excerpt TEXT NOT NULL DEFAULT '',
        quality_score INTEGER NOT NULL DEFAULT 0,
        warnings_json TEXT NOT NULL DEFAULT '[]',
        fingerprint TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL,
        due_at TEXT NOT NULL,
        interval_days REAL NOT NULL DEFAULT 0,
        ease_factor REAL NOT NULL DEFAULT 2.5,
        lapses INTEGER NOT NULL DEFAULT 0,
        learning_step INTEGER NOT NULL DEFAULT 0,
        last_reviewed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        is_archived INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS cards_due_idx ON cards (status, due_at);
      CREATE INDEX IF NOT EXISTS cards_deck_idx ON cards (deck_id, updated_at);

      CREATE TABLE IF NOT EXISTS review_logs (
        id TEXT PRIMARY KEY NOT NULL,
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
        grade TEXT NOT NULL,
        graded_at TEXT NOT NULL,
        previous_status TEXT NOT NULL,
        next_status TEXT NOT NULL,
        previous_interval_days REAL NOT NULL,
        next_interval_days REAL NOT NULL
      );

      CREATE INDEX IF NOT EXISTS review_logs_graded_at_idx ON review_logs (graded_at DESC);
      CREATE INDEX IF NOT EXISTS review_logs_card_idx ON review_logs (card_id, graded_at DESC);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);
  },
  async (db: SQLiteDatabase) => {
    await db.execAsync(`
      ALTER TABLE cards ADD COLUMN template TEXT;
      ALTER TABLE cards ADD COLUMN source_meta_json TEXT NOT NULL DEFAULT '{}';
      ALTER TABLE cards ADD COLUMN difficulty INTEGER;
      ALTER TABLE cards ADD COLUMN reps INTEGER NOT NULL DEFAULT 0;
      UPDATE cards SET type = 'misconception' WHERE type = 'mistake';
      UPDATE cards SET difficulty = 3 WHERE difficulty IS NULL;
    `);
  },
];

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<SchemaVersionRow>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  for (let index = currentVersion; index < migrations.length; index += 1) {
    await migrations[index](db);
    await db.execAsync(`PRAGMA user_version = ${index + 1}`);
  }
}
