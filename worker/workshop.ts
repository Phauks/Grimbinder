/**
 * The Workshop's items (src/lib/core/workshop/workshop.ts): one object in the shared data
 * Worker (worker/data-service.ts), so production and every preview publish to and search one
 * list. Each item keeps its versions' notes, its download count and who favourited it; the files
 * and tests of its newest few versions are in R2 (Trevor, 2026-12-18: "workshop in R2"), so the
 * object holds rows only and never nears its own size limit (security review W4). Authors are kept by account id, with the username they had when they
 * last published for Search to show.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	allNeeds,
	itemFacets,
	KEPT_FILES,
	MAX_ITEMS_PER_AUTHOR,
	type WorkshopDownload,
	type WorkshopItem,
	type WorkshopMine,
	type WorkshopPage,
	type WorkshopPublishRequest,
	type WorkshopPublishResult,
	type WorkshopVersion,
	workshopChecksum
} from '../src/lib/core/workshop/workshop.ts';
import type {
	WorkshopReviewRequest,
	WorkshopReviews
} from '../src/lib/core/workshop/workshop-reviews.ts';
import type {
	WorkshopIssueRequest,
	WorkshopIssueThread
} from '../src/lib/core/workshop/workshop-issues.ts';
import {
	dropOldFiles,
	putBackItems,
	RETIRED_TABLE,
	retireFiles,
	saveWorkshop,
	type ItemSummary,
	type RetiredFile
} from './copies/workshop.ts';
import { remote, type DataBinding } from './shared-data.ts';
import {
	deleteFromIssue,
	dropIssues,
	forgetIssues,
	ISSUE_TABLES,
	issueOpener,
	issuesBy,
	issuesOf,
	issueThread,
	openIssue,
	replyTo,
	setIssueOpen,
	type WrittenIssue
} from './workshop-issues.ts';
import {
	deleteReview,
	REVIEW_TABLE,
	reviewsBy,
	reviewsOf,
	writeReview
} from './workshop-reviews.ts';

export interface WorkshopEnv {
	DATA?: DataBinding;
}

/** The data Worker's R2 bucket of Workshop files (wrangler.data.jsonc). */
interface FilesEnv {
	WORKSHOP_FILES: R2Bucket;
	/** Where the rows are copied every night (worker/copies/). */
	COPIES: R2Bucket;
}

/** Where one version's file and tests are kept: `{ file, tests? }` as JSON. */
function fileKey(id: string, version: number): string {
	return `items/${id}/${version}`;
}

/**
 * The most bytes of kept files one account's items may hold at once (security review W4): room
 * for a hundred big art packs, not for filling the bucket.
 */
const MAX_BYTES_PER_AUTHOR = 200 * 1024 * 1024;

/** The one Workshop, in the shared data Worker; undefined where that Worker isn't bound. */
export function workshop(env: WorkshopEnv): WorkshopApi | undefined {
	return env.DATA ? remote<WorkshopApi>(env.DATA, 'workshop', 'all') : undefined;
}

/** What an account wrote on items, for its own copy of its data (account/export.ts). */
export interface WorkshopWritten {
	reviews: ReturnType<typeof reviewsBy>;
	issues: WrittenIssue[];
}

/** What the app Worker calls; each call goes over the service binding as plain data. */
export interface WorkshopApi {
	list(): Promise<WorkshopItem[]>;
	page(id: string, account?: string, admin?: boolean): Promise<WorkshopPage | undefined>;
	download(id: string, version?: number): Promise<WorkshopDownload | undefined>;
	file(id: string, version?: number): Promise<WorkshopDownload | undefined>;
	publish(
		author: string,
		authorName: string,
		item: WorkshopPublishRequest,
		now: number
	): Promise<WorkshopPublishResult>;
	favourite(account: string, id: string, on: boolean): Promise<number | undefined>;
	review(
		account: string,
		authorName: string,
		id: string,
		review: WorkshopReviewRequest,
		now: number
	): Promise<WorkshopReviews | 'gone' | 'yours'>;
	removeReview(
		account: string,
		id: string,
		review: string,
		admin?: boolean
	): Promise<WorkshopReviews | undefined>;
	issue(id: string, n: number, account?: string): Promise<WorkshopIssueThread | undefined>;
	openIssue(
		account: string,
		authorName: string,
		id: string,
		issue: WorkshopIssueRequest,
		now: number
	): Promise<number | undefined>;
	reply(
		account: string,
		authorName: string,
		id: string,
		n: number,
		text: string,
		now: number
	): Promise<boolean>;
	setIssueOpen(
		account: string,
		id: string,
		n: number,
		open: boolean,
		admin?: boolean
	): Promise<boolean>;
	removeFromIssue(
		account: string,
		id: string,
		n: number,
		reply?: string,
		admin?: boolean
	): Promise<boolean>;
	remove(author: string, id: string, admin?: boolean): Promise<boolean>;
	hide(id: string, hidden: boolean): Promise<boolean>;
	mine(account: string): Promise<WorkshopMine>;
	written(account: string): Promise<WorkshopWritten>;
	forget(account: string): Promise<void>;
}

/** The most items Search gets at once. */
const LIST_LIMIT = 1000;

interface ItemRow extends Record<string, SqlStorageValue> {
	id: string;
	kind: string;
	name: string;
	about: string;
	game: string | null;
	players: string | null;
	tags: string;
	author: string;
	author_name: string;
	version: number;
	published: number;
	updated: number;
	downloads: number;
	favourites: number;
	listed: number;
	needs: string;
	/** `WorkshopFacets` as JSON, from the newest file. */
	facets: string;
	/** 1 when an admin hid it after a report. */
	hidden: number;
}

function toItem(row: ItemRow): WorkshopItem {
	return {
		id: row.id,
		kind: row.kind as WorkshopItem['kind'],
		name: row.name,
		about: row.about,
		...(row.game === null ? {} : { game: row.game }),
		...(row.players === null ? {} : { players: JSON.parse(row.players) }),
		tags: JSON.parse(row.tags),
		author: row.author_name,
		version: row.version,
		published: row.published,
		updated: row.updated,
		downloads: row.downloads,
		favourites: row.favourites,
		listed: row.listed === 1,
		needs: JSON.parse(row.needs),
		...JSON.parse(row.facets)
	};
}

/**
 * A new item id: ten lower-case letters and digits, from 32 of them (no l, o, 0 or 1, which
 * read alike): the low five bits of each random byte pick one evenly.
 */
function newId(): string {
	const letters = 'abcdefghijkmnpqrstuvwxyz23456789';
	return [...crypto.getRandomValues(new Uint8Array(10))].map((byte) => letters[byte & 31]).join('');
}

export class Workshop extends DurableObject implements WorkshopApi {
	private readonly sql: SqlStorage;
	private readonly files: R2Bucket;
	private readonly copies: R2Bucket;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env & FilesEnv) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.files = env.WORKSHOP_FILES;
		this.copies = env.COPIES;
		this.sql.exec(RETIRED_TABLE);
		this.sql.exec(`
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
				needs TEXT NOT NULL,
				facets TEXT NOT NULL DEFAULT '{}',
				hidden INTEGER NOT NULL DEFAULT 0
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
				PRIMARY KEY (item, version)
			);
			CREATE TABLE IF NOT EXISTS favourite (
				account TEXT NOT NULL,
				item TEXT NOT NULL,
				PRIMARY KEY (account, item)
			);
			CREATE INDEX IF NOT EXISTS favourite_item ON favourite (item);
			${REVIEW_TABLE}
			${ISSUE_TABLES}
		`);
		// Hidden by an admin after a report (Trevor, 2026-12-18): a Workshop made before has no column.
		const itemColumns = this.sql.exec<{ name: string }>('PRAGMA table_info(item)').toArray();
		if (!itemColumns.some((c) => c.name === 'hidden')) {
			this.sql.exec('ALTER TABLE item ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0');
		}
		const columns = this.sql.exec<{ name: string }>('PRAGMA table_info(version)').toArray();
		// Each version's tests file (M100, 2026-12-18): a Workshop made before it has no column.
		if (!columns.some((c) => c.name === 'tests')) {
			this.sql.exec('ALTER TABLE version ADD COLUMN tests TEXT');
		}
		// Each version's checksum (Trevor, 2026-12-18). Versions published before it get theirs
		// once, from the file and tests they kept.
		const addChecksums = !columns.some((c) => c.name === 'checksum');
		if (addChecksums) this.sql.exec('ALTER TABLE version ADD COLUMN checksum TEXT');
		// Files in R2 (2026-12-18): the files a Workshop made before kept in its rows move there once.
		const moveFiles = !columns.some((c) => c.name === 'kept');
		if (moveFiles) {
			this.sql.exec('ALTER TABLE version ADD COLUMN kept INTEGER NOT NULL DEFAULT 0');
			this.sql.exec('ALTER TABLE version ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0');
		}
		if (addChecksums || moveFiles) {
			void ctx.blockConcurrencyWhile(async () => {
				if (addChecksums) await this.addChecksums();
				if (moveFiles) await this.moveFilesToR2();
			});
		}
	}

	private async moveFilesToR2(): Promise<void> {
		const rows = this.sql
			.exec<{ item: string; version: number; file: string; tests: string | null }>(
				'SELECT item, version, file, tests FROM version WHERE file IS NOT NULL'
			)
			.toArray();
		for (const v of rows) {
			const body = `{"file":${v.file}${v.tests === null ? '' : `,"tests":${v.tests}`}}`;
			await this.files.put(fileKey(v.item, v.version), body);
			this.sql.exec(
				`UPDATE version SET kept = 1, bytes = ?, file = NULL, tests = NULL
					WHERE item = ? AND version = ?`,
				body.length,
				v.item,
				v.version
			);
		}
	}

	private async addChecksums(): Promise<void> {
		const kept = this.sql
			.exec<{ item: string; version: number; file: string; tests: string | null }>(
				'SELECT item, version, file, tests FROM version WHERE file IS NOT NULL'
			)
			.toArray();
		for (const v of kept) {
			const tests = v.tests === null ? undefined : JSON.parse(v.tests);
			this.sql.exec(
				'UPDATE version SET checksum = ? WHERE item = ? AND version = ?',
				await workshopChecksum(JSON.parse(v.file), tests),
				v.item,
				v.version
			);
		}
	}

	private row(id: string): ItemRow | undefined {
		return this.sql.exec<ItemRow>('SELECT * FROM item WHERE id = ?', id).toArray()[0];
	}

	async list(): Promise<WorkshopItem[]> {
		return this.sql
			.exec<ItemRow>(
				'SELECT * FROM item WHERE listed = 1 AND hidden = 0 ORDER BY downloads DESC, updated DESC LIMIT ?',
				LIST_LIMIT
			)
			.toArray()
			.map(toItem);
	}

	/** A hidden item's page is only for its author and admins. */
	async page(id: string, account?: string, admin = false): Promise<WorkshopPage | undefined> {
		const row = this.row(id);
		if (!row) return undefined;
		const mine = row.author === account;
		if (row.hidden === 1 && !mine && !admin) return undefined;
		const versions = this.sql
			.exec<{ version: number; at: number; notes: string; kept: number; checksum: string | null }>(
				`SELECT version, at, notes, kept, checksum FROM version
					WHERE item = ? ORDER BY version DESC`,
				id
			)
			.toArray()
			.map(({ checksum, ...v }): WorkshopVersion => ({
				...v,
				kept: v.kept === 1,
				...(checksum === null ? {} : { checksum })
			}));
		const rows = new Map<string, ItemRow | undefined>();
		const needsOf = (need: string) => {
			if (!rows.has(need)) rows.set(need, this.row(need));
			const found = rows.get(need);
			return found ? (JSON.parse(found.needs) as string[]) : undefined;
		};
		const needs = allNeeds(id, needsOf).map((need) => toItem(rows.get(need) as ItemRow));
		const favourite =
			account !== undefined &&
			this.sql.exec('SELECT 1 FROM favourite WHERE account = ? AND item = ?', account, id).toArray()
				.length > 0;
		return {
			item: toItem(row),
			versions,
			needs,
			favourite,
			mine,
			reviews: reviewsOf(this.sql, id, account),
			issues: issuesOf(this.sql, id),
			hidden: row.hidden === 1
		};
	}

	/** The newest version's file, or a kept older one's, counted as a download. */
	async download(id: string, version?: number): Promise<WorkshopDownload | undefined> {
		const found = await this.file(id, version);
		if (found) this.sql.exec('UPDATE item SET downloads = downloads + 1 WHERE id = ?', id);
		return found;
	}

	/**
	 * The newest version's file, or a kept older one's (version locking), not counted: a look
	 * before downloading. None while it is hidden, or for a version whose file is no longer kept.
	 */
	async file(id: string, version?: number): Promise<WorkshopDownload | undefined> {
		const found = this.sql
			.exec<{ version: number; checksum: string }>(
				`SELECT version.version, version.checksum FROM item JOIN version
					ON version.item = item.id AND version.version = COALESCE(?, item.version)
					WHERE item.id = ? AND item.hidden = 0 AND version.kept = 1`,
				version ?? null,
				id
			)
			.toArray()[0];
		if (!found) return undefined;
		const stored = await this.files.get(fileKey(id, found.version));
		if (!stored) return undefined;
		const { file, tests } = (await stored.json()) as { file: unknown; tests?: unknown };
		return {
			id,
			version: found.version,
			file,
			...(tests === undefined ? {} : { tests }),
			checksum: found.checksum
		};
	}

	async publish(
		author: string,
		authorName: string,
		item: WorkshopPublishRequest,
		now: number
	): Promise<WorkshopPublishResult> {
		const missing = item.needs.some((need) => !this.row(need));
		if (missing) return { ok: false, reason: 'needs-missing' };
		const body = JSON.stringify(
			item.tests === undefined ? { file: item.file } : { file: item.file, tests: item.tests }
		);
		const held = this.sql
			.exec<{ n: number | null }>(
				`SELECT SUM(version.bytes) AS n FROM version JOIN item ON item.id = version.item
					WHERE item.author = ? AND version.kept = 1`,
				author
			)
			.one().n;
		if ((held ?? 0) + body.length > MAX_BYTES_PER_AUTHOR) return { ok: false, reason: 'full' };
		const shared = [
			item.name,
			item.about,
			item.game ?? null,
			item.players ? JSON.stringify(item.players) : null,
			JSON.stringify(item.tags),
			authorName,
			item.listed ? 1 : 0,
			JSON.stringify(item.needs),
			JSON.stringify(itemFacets(item.kind, item.file))
		];

		let id = item.id;
		let version = 1;
		if (id === undefined) {
			const count = this.sql
				.exec<{ n: number }>('SELECT COUNT(*) AS n FROM item WHERE author = ?', author)
				.one().n;
			if (count >= MAX_ITEMS_PER_AUTHOR) return { ok: false, reason: 'full' };
			do id = newId();
			while (this.row(id));
			this.sql.exec(
				`INSERT INTO item (id, kind, name, about, game, players, tags, author_name, listed,
					needs, facets, author, version, published, updated)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
				id,
				item.kind,
				...shared,
				author,
				now,
				now
			);
		} else {
			const row = this.row(id);
			if (!row) return { ok: false, reason: 'not-found' };
			if (row.author !== author) return { ok: false, reason: 'not-yours' };
			if (row.kind !== item.kind) return { ok: false, reason: 'kind-changed' };
			version = row.version + 1;
			this.sql.exec(
				`UPDATE item SET name = ?, about = ?, game = ?, players = ?, tags = ?, author_name = ?,
					listed = ?, needs = ?, facets = ?, version = ?, updated = ? WHERE id = ?`,
				...shared,
				version,
				now,
				id
			);
		}
		await this.files.put(fileKey(id, version), body);
		this.sql.exec(
			`INSERT INTO version (item, version, at, notes, checksum, kept, bytes)
				VALUES (?, ?, ?, ?, ?, 1, ?)`,
			id,
			version,
			now,
			item.notes,
			item.checksum,
			body.length
		);
		// Older versions keep their notes; only the newest few keep their files and tests.
		const old = this.keptFiles(id, version - KEPT_FILES);
		if (old.length) {
			await retireFiles(this.ctx.storage, this.files, author, old, now);
			this.sql.exec(
				`UPDATE version SET kept = 0, bytes = 0, checksum = NULL
					WHERE item = ? AND version <= ?`,
				id,
				version - KEPT_FILES
			);
		}
		return { ok: true, id, version };
	}

	/** Adds or takes away one favourite; the item's new count, or undefined when it is gone. */
	async favourite(account: string, id: string, on: boolean): Promise<number | undefined> {
		if (!this.row(id)) return undefined;
		const had =
			this.sql.exec('SELECT 1 FROM favourite WHERE account = ? AND item = ?', account, id).toArray()
				.length > 0;
		if (on && !had) {
			this.sql.exec('INSERT INTO favourite (account, item) VALUES (?, ?)', account, id);
			this.sql.exec('UPDATE item SET favourites = favourites + 1 WHERE id = ?', id);
		} else if (!on && had) {
			this.sql.exec('DELETE FROM favourite WHERE account = ? AND item = ?', account, id);
			this.sql.exec('UPDATE item SET favourites = favourites - 1 WHERE id = ?', id);
		}
		return this.row(id)?.favourites;
	}

	/** Writes or changes an account's review; never the author's own item, or a hidden one. */
	async review(
		account: string,
		authorName: string,
		id: string,
		review: WorkshopReviewRequest,
		now: number
	): Promise<WorkshopReviews | 'gone' | 'yours'> {
		const row = this.row(id);
		if (!row || row.hidden === 1) return 'gone';
		if (row.author === account) return 'yours';
		const version = Math.min(review.version, row.version);
		writeReview(this.sql, id, account, authorName, { ...review, version }, now);
		return reviewsOf(this.sql, id, account);
	}

	/** Deletes an account's own review, or any for an admin; the item's reviews after it. */
	async removeReview(
		account: string,
		id: string,
		review: string,
		admin = false
	): Promise<WorkshopReviews | undefined> {
		if (!deleteReview(this.sql, id, review, account, admin)) return undefined;
		return reviewsOf(this.sql, id, account);
	}

	/** The item, unless it is gone or hidden: its issues are read and written only while it shows. */
	private shown(id: string): ItemRow | undefined {
		const row = this.row(id);
		return row?.hidden === 0 ? row : undefined;
	}

	/** One issue opened, with its replies. */
	async issue(id: string, n: number, account?: string): Promise<WorkshopIssueThread | undefined> {
		const row = this.shown(id);
		return row && issueThread(this.sql, id, n, row.author, account);
	}

	/** Opens an issue on an item; its number, or undefined when the item is gone. */
	async openIssue(
		account: string,
		authorName: string,
		id: string,
		issue: WorkshopIssueRequest,
		now: number
	): Promise<number | undefined> {
		const row = this.shown(id);
		if (!row) return undefined;
		const version = Math.min(issue.version, row.version);
		return openIssue(this.sql, id, account, authorName, { ...issue, version }, now);
	}

	async reply(
		account: string,
		authorName: string,
		id: string,
		n: number,
		text: string,
		now: number
	): Promise<boolean> {
		return this.shown(id) !== undefined && replyTo(this.sql, id, n, account, authorName, text, now);
	}

	/** Closes an issue or opens it again: the item's author, whoever opened it, or an admin. */
	async setIssueOpen(
		account: string,
		id: string,
		n: number,
		open: boolean,
		admin = false
	): Promise<boolean> {
		const row = this.shown(id);
		const opener = row && issueOpener(this.sql, id, n);
		if (!row || opener === undefined) return false;
		if (!admin && account !== row.author && account !== opener) return false;
		setIssueOpen(this.sql, id, n, open, row.version);
		return true;
	}

	/** Deletes an issue, or one reply: its writer's own, or any for an admin. */
	async removeFromIssue(
		account: string,
		id: string,
		n: number,
		reply?: string,
		admin = false
	): Promise<boolean> {
		return deleteFromIssue(this.sql, id, n, reply, account, admin);
	}

	/** Takes an item down, with its versions, favourites, reviews and issues: its author's, or any for an admin. */
	async remove(author: string, id: string, admin = false): Promise<boolean> {
		const row = this.row(id);
		if (!row || (row.author !== author && !admin)) return false;
		await this.drop(id);
		return true;
	}

	/** An admin hides an item after a report, or shows it again; false when it is gone. */
	async hide(id: string, hidden: boolean): Promise<boolean> {
		if (!this.row(id)) return false;
		this.sql.exec('UPDATE item SET hidden = ? WHERE id = ?', hidden ? 1 : 0, id);
		return true;
	}

	async mine(account: string): Promise<WorkshopMine> {
		return {
			published: this.sql
				.exec<ItemRow>('SELECT * FROM item WHERE author = ? ORDER BY updated DESC', account)
				.toArray()
				.map(toItem),
			favourites: this.sql
				.exec<{ item: string }>('SELECT item FROM favourite WHERE account = ?', account)
				.toArray()
				.map((row) => row.item)
		};
	}

	async written(account: string): Promise<WorkshopWritten> {
		return { reviews: reviewsBy(this.sql, account), issues: issuesBy(this.sql, account) };
	}

	/** A deleted account: its items, its favourites, its reviews and its issues go. */
	async forget(account: string): Promise<void> {
		const own = this.sql
			.exec<{ id: string }>('SELECT id FROM item WHERE author = ?', account)
			.toArray();
		for (const { id } of own) await this.drop(id);
		const favourited = this.sql
			.exec<{ item: string }>('SELECT item FROM favourite WHERE account = ?', account)
			.toArray();
		for (const { item } of favourited) {
			this.sql.exec('UPDATE item SET favourites = favourites - 1 WHERE id = ?', item);
		}
		this.sql.exec('DELETE FROM favourite WHERE account = ?', account);
		this.sql.exec('DELETE FROM review WHERE account = ?', account);
		forgetIssues(this.sql, account);
	}

	/** The kept files of an item's versions, up to version `last`. */
	private keptFiles(id: string, last = Number.MAX_SAFE_INTEGER): RetiredFile[] {
		return this.sql
			.exec<{ version: number; bytes: number }>(
				'SELECT version, bytes FROM version WHERE item = ? AND version <= ? AND kept = 1',
				id,
				last
			)
			.toArray()
			.map(({ version, bytes }) => ({ key: fileKey(id, version), bytes }));
	}

	/** Files no item has used for 30 days go (worker/copies/workshop.ts). */
	async alarm(): Promise<void> {
		await dropOldFiles(this.ctx.storage, this.files, Date.now());
	}

	async itemIds(): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM item')
			.toArray()
			.map((row) => row.id);
	}

	/** Writes the Workshop's part of a nightly copy, and says what is in it. */
	async saveCopy(path: string): Promise<ItemSummary[]> {
		return saveWorkshop(this.copies, path, this.sql);
	}

	/** Puts back these items from a copy, where they are gone; the ones put back. */
	async putBack(path: string, ids: string[], accounts: string[]): Promise<string[]> {
		return putBackItems(this.copies, path, this.sql, this.files, fileKey, ids, accounts);
	}

	private async drop(id: string): Promise<void> {
		const { ctx, files } = this;
		const author = this.row(id)?.author ?? '';
		await retireFiles(ctx.storage, files, author, this.keptFiles(id), Date.now());
		this.sql.exec('DELETE FROM item WHERE id = ?', id);
		this.sql.exec('DELETE FROM version WHERE item = ?', id);
		this.sql.exec('DELETE FROM favourite WHERE item = ?', id);
		this.sql.exec('DELETE FROM review WHERE item = ?', id);
		dropIssues(this.sql, id);
	}
}
