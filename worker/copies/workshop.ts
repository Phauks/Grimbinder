/**
 * The Workshop in a nightly copy (copies.ts): its rows. The items' own files stay in their R2
 * bucket, where one no longer used is kept 30 days (`retireFiles`), as long as any copy that
 * names it.
 */
import { COPY_KEPT_MS } from '../../src/lib/core/protocol/account/admin-copies-protocol.ts';
import type { ItemPictures } from '../../src/lib/core/workshop/workshop-pictures.ts';
import { forgetCredited } from '../workshop-credited.ts';
import { itemPlace } from '../workshop-people.ts';
import { addRows, rowsOf, type Row } from './rows.ts';
import { readFile, writeFile } from './files.ts';

/** What accounts did with an item, each row naming its `item` and `account`. */
const DONE_TABLES = ['favourite', 'review', 'issue', 'reply'] as const;

/** A copy made before a table was added has no rows for it. */
type WorkshopCopy = Record<'item' | 'version', Row[]> &
	Partial<
		Record<
			(typeof DONE_TABLES)[number] | 'person' | 'credited' | 'credit_refused' | 'picture' | 'daily',
			Row[]
		>
	>;

export interface ItemSummary {
	id: string;
	name: string;
	/** The author's username, and the id of their account (never sent to a device). */
	author: string;
	account: string;
}

/** The most bytes of one author's retired files kept; past it the oldest go at once. */
const MAX_RETIRED_BYTES = 200 * 1024 * 1024;

/** Files no item uses any more, by when that was, until the alarm deletes them. */
export const RETIRED_TABLE = `
	CREATE TABLE IF NOT EXISTS retired_file (
		key TEXT PRIMARY KEY,
		author TEXT NOT NULL,
		bytes INTEGER NOT NULL,
		at INTEGER NOT NULL
	);
`;

export interface RetiredFile {
	key: string;
	bytes: number;
}

/** Keeps files an item has just stopped using until no copy can need them. */
export async function retireFiles(
	storage: DurableObjectStorage,
	files: R2Bucket,
	author: string,
	retired: readonly RetiredFile[],
	now: number
): Promise<void> {
	const { sql } = storage;
	for (const { key, bytes } of retired) {
		sql.exec(
			'INSERT OR REPLACE INTO retired_file (key, author, bytes, at) VALUES (?, ?, ?, ?)',
			key,
			author,
			bytes,
			now
		);
	}
	let held = 0;
	const over = sql
		.exec<{ key: string; bytes: number }>(
			'SELECT key, bytes FROM retired_file WHERE author = ? ORDER BY at DESC, key DESC',
			author
		)
		.toArray()
		.filter(({ bytes }) => (held += bytes) > MAX_RETIRED_BYTES);
	await deleteRetired(sql, files, over);
	if ((await storage.getAlarm()) === null) await storage.setAlarm(now + COPY_KEPT_MS);
}

/** Deletes the files kept long enough, and says when to look again. */
export async function dropOldFiles(
	storage: DurableObjectStorage,
	files: R2Bucket,
	now: number
): Promise<void> {
	const { sql } = storage;
	const old = sql
		.exec<{ key: string }>('SELECT key FROM retired_file WHERE at <= ?', now - COPY_KEPT_MS)
		.toArray();
	await deleteRetired(sql, files, old);
	const { next } = sql
		.exec<{ next: number | null }>('SELECT MIN(at) AS next FROM retired_file')
		.one();
	if (next !== null) await storage.setAlarm(next + COPY_KEPT_MS);
}

async function deleteRetired(
	sql: SqlStorage,
	files: R2Bucket,
	retired: readonly { key: string }[]
): Promise<void> {
	// R2 deletes at most 1,000 at once.
	for (let i = 0; i < retired.length; i += 1000) {
		await files.delete(retired.slice(i, i + 1000).map(({ key }) => key));
	}
	for (const { key } of retired) sql.exec('DELETE FROM retired_file WHERE key = ?', key);
}

export async function saveWorkshop(
	copies: R2Bucket,
	path: string,
	sql: SqlStorage
): Promise<ItemSummary[]> {
	const copy: WorkshopCopy = {
		item: rowsOf(sql, 'item'),
		version: rowsOf(sql, 'version')
	};
	for (const table of [
		...DONE_TABLES,
		'person',
		'credited',
		'credit_refused',
		'picture',
		'daily'
	] as const)
		copy[table] = rowsOf(sql, table);
	await writeFile(copies, path, copy);
	return copy.item.map((row) => ({
		id: String(row.id),
		name: String(row.name),
		author: String(row.author_name),
		account: String(row.author)
	}));
}

/** The rows of a table that are about one item. */
const ofItem = (rows: Row[] = [], id: string): Row[] => rows.filter((row) => row.item === id);

/** An item's `pictures` column with only those whose files are still kept. */
function stillThere(names: SqlStorageValue, kept: ReadonlySet<SqlStorageValue>): SqlStorageValue {
	if (typeof names !== 'string') return null;
	const { logo, pictures } = JSON.parse(names) as ItemPictures;
	return JSON.stringify({
		...(logo && kept.has(logo) ? { logo } : {}),
		pictures: pictures.filter((hash) => kept.has(hash))
	} satisfies ItemPictures);
}

/**
 * Puts back items that are gone, with the versions whose files are still kept, and the
 * favourites, reviews, issues, replies and collaborators among `accounts`, the accounts there are
 * now. Returns the items put back; one still here, or whose newest file is gone, is left alone.
 */
export async function putBackItems(
	copies: R2Bucket,
	path: string,
	sql: SqlStorage,
	files: R2Bucket,
	keys: {
		fileKey: (id: string, version: number) => string;
		pictureKey: (id: string, hash: string) => string;
	},
	ids: readonly string[],
	accounts: readonly string[]
): Promise<string[]> {
	const { fileKey, pictureKey } = keys;
	const copy = await readFile<WorkshopCopy>(copies, path);
	const back: string[] = [];
	for (const id of ids) {
		const item = copy?.item.find((row) => row.id === id);
		if (!copy || !item) continue;
		if (sql.exec('SELECT 1 FROM item WHERE id = ?', id).toArray().length) continue;
		const versions: Row[] = [];
		for (const row of copy.version.filter((v) => v.item === id)) {
			const there = row.kept === 1 && (await files.head(fileKey(id, Number(row.version))));
			versions.push(there ? row : { ...row, kept: 0, bytes: 0, checksum: null });
		}
		if (!versions.some((v) => v.version === item.version && v.kept === 1)) continue;
		const done = (table: (typeof DONE_TABLES)[number]) =>
			(copy[table] ?? []).filter(
				(row) => row.item === id && accounts.includes(String(row.account))
			);
		const issues = new Set(done('issue').map((row) => row.n));
		const pictures: Row[] = [];
		for (const row of (copy.picture ?? []).filter((p) => p.item === id)) {
			if (await files.head(pictureKey(id, String(row.hash)))) pictures.push(row);
		}
		addRows(sql, 'item', [
			{
				...item,
				favourites: done('favourite').length,
				pictures: stillThere(item.pictures ?? null, new Set(pictures.map((p) => p.hash)))
			}
		]);
		addRows(sql, 'picture', pictures);
		addRows(
			sql,
			'daily',
			(copy.daily ?? []).filter((row) => row.item === id)
		);
		addRows(sql, 'version', versions);
		addRows(sql, 'favourite', done('favourite'));
		addRows(sql, 'review', done('review'));
		addRows(sql, 'issue', done('issue'));
		// A reply to an issue whose writer has no account any more goes with it.
		addRows(
			sql,
			'reply',
			done('reply').filter((row) => issues.has(row.issue))
		);
		addRows(
			sql,
			'person',
			(copy.person ?? []).filter(
				(row) => row.place === itemPlace(id) && accounts.includes(String(row.account))
			)
		);
		// Each account is asked again: it may have said no since the copy was made.
		addRows(
			sql,
			'credited',
			ofItem(copy.credited, id).map((row) => ({ ...row, accepted: 0 }))
		);
		addRows(sql, 'credit_refused', ofItem(copy.credit_refused, id));
		// An account deleted since is on no credit, as when it was deleted.
		for (const { account } of ofItem(copy.credited, id)) {
			if (!accounts.includes(String(account))) forgetCredited(sql, String(account));
		}
		for (const key of [
			...versions.map(({ version }) => fileKey(id, Number(version))),
			...pictures.map(({ hash }) => pictureKey(id, String(hash)))
		]) {
			sql.exec('DELETE FROM retired_file WHERE key = ?', key);
		}
		back.push(id);
	}
	return back;
}
