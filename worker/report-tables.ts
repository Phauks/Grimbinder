/** The reports' table in the report box's storage (report-box.ts), with each column added since. */
export function reportTables(sql: SqlStorage): void {
	// admin_users held admins added in the app until 2026-10-22; no longer read, never dropped.
	sql.exec(`
		CREATE TABLE IF NOT EXISTS admin_users (
			user_id TEXT PRIMARY KEY,
			added_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS reports (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			kind TEXT NOT NULL,
			title TEXT NOT NULL,
			body TEXT NOT NULL,
			details TEXT,
			contact TEXT,
			page TEXT,
			build TEXT,
			device TEXT,
			status TEXT NOT NULL DEFAULT 'new',
			created_at INTEGER NOT NULL
		);
	`);
	// The sending account (Trevor, 2026-10-19: filter reports by user). Reports stored
	// before it, and those sent signed out, have none.
	const columns = sql.exec<{ name: string }>('PRAGMA table_info(reports)').toArray();
	const add = (name: string, type = 'TEXT') => {
		if (!columns.some((c) => c.name === name)) {
			sql.exec(`ALTER TABLE reports ADD COLUMN ${name} ${type}`);
		}
	};
	add('user_id');
	// The script it was sent from (Trevor, 2026-10-22), as TPI's JSON, and its name.
	add('script');
	add('script_name');
	// The game it was sent from, when the Storyteller turned it on (Trevor, 2026-10-30).
	add('game');
	// The message it is about (2026-12-22), as `ReportedMessage` JSON.
	add('message');
	// What it is about, as `StoredAbout` JSON, and the rule broken (the Dec 22 admin review).
	add('about');
	add('rule');
	// A Workshop item's draft it is about, as it was then (2026-12-27), as JSON.
	add('draft');
	// When it was closed, for `dropClosed`; one closed before this was kept counts from its start.
	add('closed_at', 'INTEGER');
	// A moderator sent it on to the admins.
	add('for_admins', 'INTEGER');
	// The app's own id (outbox.svelte.ts): one resent after a dropped connection is stored once.
	add('send_id');
	sql.exec(
		'CREATE UNIQUE INDEX IF NOT EXISTS reports_send_id ON reports (send_id) WHERE send_id IS NOT NULL'
	);
}
