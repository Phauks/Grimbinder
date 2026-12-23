/** The tables of an account (`AccountUser`), but for its files' (files.ts) and last use (use.ts). */
export const USER_TABLES = `
	CREATE TABLE IF NOT EXISTS profile (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		email TEXT NOT NULL,
		created_at INTEGER NOT NULL
	);
	-- Everyone signs in afresh (Trevor, 2026-12-23): the sessions from before then are gone.
	DROP TABLE IF EXISTS session;
	CREATE TABLE IF NOT EXISTS sessions (
		id TEXT PRIMARY KEY,
		token_hash TEXT NOT NULL UNIQUE,
		device TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		last_seen_at INTEGER NOT NULL
	);
	-- The word-chain account id. Older accounts have no row: their id is this object's.
	CREATE TABLE IF NOT EXISTS account (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		account_id TEXT NOT NULL
	);
	-- Sessions made without "Remember me": they end after a shorter time unused.
	CREATE TABLE IF NOT EXISTS short_session (id TEXT PRIMARY KEY);
	-- When someone last proved on this session that the account is theirs: by signing in, or by a
	-- code or the password asked for again (CONFIRMED_MS).
	CREATE TABLE IF NOT EXISTS session_confirmed (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
	-- Where each session was last used, roughly (Cloudflare's city and country; no IP).
	CREATE TABLE IF NOT EXISTS session_place (
		id TEXT PRIMARY KEY,
		city TEXT,
		country TEXT
	);
	-- The password's PBKDF2-SHA256 hash and salt; no row means sign-in by emailed code only.
	CREATE TABLE IF NOT EXISTS password (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		hash TEXT NOT NULL,
		salt TEXT NOT NULL,
		iterations INTEGER NOT NULL,
		updated_at INTEGER NOT NULL
	);
	-- Its own table, so accounts made before usernames need no change to the profile table.
	CREATE TABLE IF NOT EXISTS username (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		name TEXT NOT NULL
	);
	-- Which privacy policy version the user accepted, and when (Trevor, 2026-10-18).
	CREATE TABLE IF NOT EXISTS privacy (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		version TEXT NOT NULL,
		accepted_at INTEGER NOT NULL
	);
	-- A row once this account is in the admins' list (objects/directory.ts).
	CREATE TABLE IF NOT EXISTS listed (id INTEGER PRIMARY KEY CHECK (id = 1));
	-- The profile icon: an official character's id (Trevor, 2026-10-18), never an image.
	CREATE TABLE IF NOT EXISTS icon (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		character_id TEXT NOT NULL
	);
	-- When the person said they are 18 or over, for Public games.
	CREATE TABLE IF NOT EXISTS adult (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		confirmed_at INTEGER NOT NULL
	);
	CREATE TABLE IF NOT EXISTS doc (
		kind TEXT NOT NULL,
		id TEXT NOT NULL,
		rev INTEGER NOT NULL,
		updated_at INTEGER NOT NULL,
		deleted INTEGER NOT NULL DEFAULT 0,
		body TEXT,
		PRIMARY KEY (kind, id)
	);
	-- The account's change counter: a device asks for documents changed after a value.
	CREATE TABLE IF NOT EXISTS sync_counter (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		value INTEGER NOT NULL
	);
	INSERT OR IGNORE INTO sync_counter (id, value) VALUES (1, 1);
	-- The counter's value when each document last changed.
	CREATE TABLE IF NOT EXISTS doc_seq (
		kind TEXT NOT NULL,
		id TEXT NOT NULL,
		seq INTEGER NOT NULL,
		PRIMARY KEY (kind, id)
	);
	CREATE INDEX IF NOT EXISTS doc_seq_by_seq ON doc_seq (seq);
	-- Documents saved before the counter existed count as changed at 1.
	INSERT OR IGNORE INTO doc_seq (kind, id, seq) SELECT kind, id, 1 FROM doc;
	-- API keys (account-keys.ts): only a hash of each key's secret is kept. items is a JSON
	-- list of Workshop item ids and addresses one of address ranges, each NULL for all.
	-- Keys in the earlier tables are not carried over (no migrations).
	DROP TABLE IF EXISTS api_key;
	DROP TABLE IF EXISTS account_key;
	CREATE TABLE IF NOT EXISTS api_keys (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		scopes TEXT NOT NULL,
		items TEXT,
		addresses TEXT,
		secret_hash TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		starts_at INTEGER,
		expires_at INTEGER,
		last_used_at INTEGER
	);
	-- Settings profiles were removed (Trevor, 2026-11-09); one 'settings' document replaced them.
	DELETE FROM doc_seq WHERE kind = 'settings-profile';
	DELETE FROM doc WHERE kind = 'settings-profile';
	-- How many times it asked the Helper in its last month of use: a count, never the words.
	CREATE TABLE IF NOT EXISTS helper_asks (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		month TEXT NOT NULL,
		asked INTEGER NOT NULL
	);
`;

/** When the person said they are 18 or over; undefined while they haven't. */
export function adultSince(sql: SqlStorage): number | undefined {
	return sql.exec<{ at: number }>('SELECT confirmed_at AS at FROM adult').toArray()[0]?.at;
}
