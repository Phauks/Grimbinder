/**
 * The Workshop object's tables (worker/workshop.ts), with the columns one made earlier lacks
 * and where its R2 files are.
 */
import { workshopChecksum } from '../src/lib/core/workshop/workshop.ts';
import { RETIRED_TABLE } from './copies/workshop.ts';
import { COUNT_TABLES } from './workshop-achievements.ts';
import { CREDITED_TABLES } from './workshop-credited.ts';
import { FOLLOW_TABLE } from './workshop-follows.ts';
import { ISSUE_TABLES } from './workshop-issues.ts';
import { DAILY_TABLE } from './workshop-daily.ts';
import { PEOPLE_TABLE } from './workshop-people.ts';
import { REVIEW_TABLE } from './workshop-reviews.ts';
import { ASIDE_TABLE } from './set-aside.ts';
import { CLOSE_UP_TABLE } from './workshop-close-up.ts';

/** Where an item version's file and tests are kept in R2. */
export function fileKey(id: string, version: number): string {
	return `items/${id}/${version}`;
}

/** Where one of an item's pictures is kept in R2, by the SHA-256 of its bytes. */
export const pictureKey = (id: string, hash: string): string => `pictures/${id}/${hash}`;

/** Columns added since the first Workshop, by table. */
const ADDED: Readonly<Record<string, readonly (readonly [name: string, type: string])[]>> = {
	item: [
		// Hidden by an admin after a report (Trevor, 2026-12-18).
		['hidden', 'INTEGER NOT NULL DEFAULT 0'],
		// Private sharing and the beta code (Trevor, 2026-12-22, workshop-share.ts).
		['people_only', 'INTEGER NOT NULL DEFAULT 0'],
		['beta_code', 'TEXT'],
		['code_uses', 'INTEGER NOT NULL DEFAULT 0'],
		// Whether AI was used (Trevor, 2026-12-22, workshop-ai.ts); unknown for those before it.
		['ai', 'TEXT'],
		// The languages it is in (Trevor, 2026-12-23); unknown for those before it.
		['languages', 'TEXT'],
		// Its logo and pictures, `ItemPictures` as JSON (Trevor, 2026-12-24).
		['pictures', 'TEXT'],
		// Who made it and its parts, `PartCredits` as JSON, and the names taken off (Trevor, 2026-12-26).
		['credits', 'TEXT'],
		['taken_off', "TEXT NOT NULL DEFAULT '[]'"],
		// When an admin made it Discover's pick (Trevor, 2026-12-26); 0 while it isn't one.
		['picked', 'INTEGER NOT NULL DEFAULT 0']
	],
	version: [
		// Each version's tests file (M100, 2026-12-18).
		['tests', 'TEXT'],
		// Who published each version (collaborators, 2026-12-22); unknown for those before it.
		['by_name', 'TEXT'],
		// For beta testers until it is released, with what it changes on the item then.
		['beta', 'INTEGER NOT NULL DEFAULT 0'],
		['details', 'TEXT']
	],
	person: [['role', "TEXT NOT NULL DEFAULT 'collaborator'"]]
};

/** Makes the tables; what is left to do before the object answers, when anything is. */
export function openTables(sql: SqlStorage, files: R2Bucket): (() => Promise<void>) | undefined {
	sql.exec(RETIRED_TABLE);
	sql.exec(FOLLOW_TABLE);
	sql.exec(COUNT_TABLES);
	sql.exec(CLOSE_UP_TABLE);
	sql.exec(`
		CREATE TABLE IF NOT EXISTS item (
			id TEXT PRIMARY KEY,
			kind TEXT NOT NULL,
			name TEXT NOT NULL,
			about TEXT NOT NULL,
			game TEXT,
			players TEXT,
			tags TEXT NOT NULL,
			author TEXT NOT NULL,
			author_name TEXT NOT NULL,
			version INTEGER NOT NULL,
			published INTEGER NOT NULL,
			updated INTEGER NOT NULL,
			downloads INTEGER NOT NULL DEFAULT 0,
			favourites INTEGER NOT NULL DEFAULT 0,
			listed INTEGER NOT NULL,
			people_only INTEGER NOT NULL DEFAULT 0,
			beta_code TEXT,
			code_uses INTEGER NOT NULL DEFAULT 0,
			needs TEXT NOT NULL,
			facets TEXT NOT NULL DEFAULT '{}',
			ai TEXT,
			languages TEXT,
			pictures TEXT,
			credits TEXT,
			taken_off TEXT NOT NULL DEFAULT '[]',
			hidden INTEGER NOT NULL DEFAULT 0,
			picked INTEGER NOT NULL DEFAULT 0
		);
		CREATE INDEX IF NOT EXISTS item_author ON item (author);
		CREATE TABLE IF NOT EXISTS version (
			item TEXT NOT NULL,
			version INTEGER NOT NULL,
			at INTEGER NOT NULL,
			notes TEXT NOT NULL,
			file TEXT,
			tests TEXT,
			checksum TEXT,
			kept INTEGER NOT NULL DEFAULT 0,
			bytes INTEGER NOT NULL DEFAULT 0,
			by_name TEXT,
			beta INTEGER NOT NULL DEFAULT 0,
			details TEXT,
			PRIMARY KEY (item, version)
		);
		CREATE TABLE IF NOT EXISTS picture (
			item TEXT NOT NULL,
			hash TEXT NOT NULL,
			type TEXT NOT NULL,
			bytes INTEGER NOT NULL,
			PRIMARY KEY (item, hash)
		);
		CREATE TABLE IF NOT EXISTS favourite (
			account TEXT NOT NULL,
			item TEXT NOT NULL,
			PRIMARY KEY (account, item)
		);
		CREATE INDEX IF NOT EXISTS favourite_item ON favourite (item);
		${DAILY_TABLE}
		${REVIEW_TABLE}
		${ISSUE_TABLES}
		${PEOPLE_TABLE}
		${CREDITED_TABLES}
		${ASIDE_TABLE}
	`);
	const columnsOf = (table: string) =>
		sql
			.exec<{ name: string }>(`PRAGMA table_info(${table})`)
			.toArray()
			.map((column) => column.name);
	for (const [table, columns] of Object.entries(ADDED)) {
		const there = columnsOf(table);
		for (const [name, type] of columns) {
			if (!there.includes(name)) sql.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
		}
	}
	const columns = columnsOf('version');
	// Each version's checksum (Trevor, 2026-12-18). Versions published before it get theirs
	// once, from the file and tests they kept.
	const checksums = !columns.includes('checksum');
	if (checksums) sql.exec('ALTER TABLE version ADD COLUMN checksum TEXT');
	// Files in R2 (2026-12-18): the files a Workshop made before kept in its rows move there once.
	const move = !columns.includes('kept');
	if (move) {
		sql.exec('ALTER TABLE version ADD COLUMN kept INTEGER NOT NULL DEFAULT 0');
		sql.exec('ALTER TABLE version ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0');
	}
	if (!checksums && !move) return undefined;
	return async () => {
		if (checksums) await addChecksums(sql);
		if (move) await moveFilesToR2(sql, files);
	};
}

async function moveFilesToR2(sql: SqlStorage, files: R2Bucket): Promise<void> {
	const rows = sql
		.exec<{ item: string; version: number; file: string; tests: string | null }>(
			'SELECT item, version, file, tests FROM version WHERE file IS NOT NULL'
		)
		.toArray();
	for (const v of rows) {
		const body = `{"file":${v.file}${v.tests === null ? '' : `,"tests":${v.tests}`}}`;
		await files.put(fileKey(v.item, v.version), body);
		sql.exec(
			`UPDATE version SET kept = 1, bytes = ?, file = NULL, tests = NULL
				WHERE item = ? AND version = ?`,
			body.length,
			v.item,
			v.version
		);
	}
}

async function addChecksums(sql: SqlStorage): Promise<void> {
	const kept = sql
		.exec<{ item: string; version: number; file: string; tests: string | null }>(
			'SELECT item, version, file, tests FROM version WHERE file IS NOT NULL'
		)
		.toArray();
	for (const v of kept) {
		const tests = v.tests === null ? undefined : JSON.parse(v.tests);
		sql.exec(
			'UPDATE version SET checksum = ? WHERE item = ? AND version = ?',
			await workshopChecksum(JSON.parse(v.file), tests),
			v.item,
			v.version
		);
	}
}
