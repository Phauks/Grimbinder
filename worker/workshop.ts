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
	type InvitationAnswer,
	managesItem,
	type PeopleChange,
	type PeopleRefusal,
	type PeopleResult,
	type WorkshopInvitation,
	type WorkshopPerson,
	type WorkshopRole
} from '../src/lib/core/workshop/workshop-people.ts';
import { remote, type DataBinding } from './shared-data.ts';
import {
	deleteFromIssue,
	dropIssues,
	forgetIssues,
	ISSUE_TABLES,
	issueOpener,
	issuesOf,
	issueThread,
	openIssue,
	replyTo,
	setIssueOpen
} from './workshop-issues.ts';
import {
	answerAt,
	clearPlace,
	forgetPerson,
	invite,
	itemPlace,
	type Named,
	PEOPLE_TABLE,
	peopleAt,
	personAt,
	place,
	removeNamed,
	renamePerson,
	teamPlace,
	teamsOf,
	worksAt
} from './workshop-people.ts';
import { deleteReview, REVIEW_TABLE, reviewsOf, writeReview } from './workshop-reviews.ts';

export interface WorkshopEnv {
	DATA?: DataBinding;
}

/** The data Worker's R2 bucket of Workshop files (wrangler.data.jsonc). */
interface FilesEnv {
	WORKSHOP_FILES: R2Bucket;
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
	mine(account: string, name: string | null): Promise<WorkshopMine>;
	/** `invitee` is who an invitation names, looked up; undefined when there is nobody to ask. */
	changePeople(
		by: Named,
		id: string,
		change: PeopleChange,
		invitee: Named | undefined,
		now: number
	): Promise<PeopleResult | 'gone'>;
	team(account: string): Promise<WorkshopPerson[]>;
	changeTeam(
		by: Named,
		change: PeopleChange,
		invitee: Named | undefined,
		now: number
	): Promise<PeopleResult>;
	answer(account: string, answer: InvitationAnswer): Promise<boolean>;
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

	constructor(ctx: DurableObjectState, env: Cloudflare.Env & FilesEnv) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.files = env.WORKSHOP_FILES;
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
				by_name TEXT,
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
			${PEOPLE_TABLE}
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
		// Who published each version (collaborators, 2026-12-22); unknown for those before it.
		if (!columns.some((c) => c.name === 'by_name')) {
			this.sql.exec('ALTER TABLE version ADD COLUMN by_name TEXT');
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

	/** What `account` is to an item; undefined for anyone who doesn't work on it. */
	private role(row: ItemRow, account: string | undefined): WorkshopRole | undefined {
		if (account === undefined) return undefined;
		if (row.author === account) return 'owner';
		if (worksAt(this.sql, teamPlace(row.author), account)) return 'member';
		return worksAt(this.sql, itemPlace(row.id), account) ? 'collaborator' : undefined;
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

	/** A hidden item's page is only for who works on it and admins. */
	async page(id: string, account?: string, admin = false): Promise<WorkshopPage | undefined> {
		const row = this.row(id);
		if (!row) return undefined;
		const role = this.role(row, account);
		if (row.hidden === 1 && !role && !admin) return undefined;
		const versions = this.sql
			.exec<{
				version: number;
				at: number;
				notes: string;
				kept: number;
				checksum: string | null;
				by_name: string | null;
			}>(
				`SELECT version, at, notes, kept, checksum, by_name FROM version
					WHERE item = ? ORDER BY version DESC`,
				id
			)
			.toArray()
			.map(({ checksum, by_name, ...v }): WorkshopVersion => ({
				...v,
				kept: v.kept === 1,
				...(by_name === null ? {} : { by: by_name }),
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
			...(role ? { role } : {}),
			people: peopleAt(this.sql, itemPlace(id), managesItem(role)),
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

	/** The bytes of kept files an account's items hold. */
	private bytesHeld(author: string): number {
		return (
			this.sql
				.exec<{ n: number | null }>(
					`SELECT SUM(version.bytes) AS n FROM version JOIN item ON item.id = version.item
						WHERE item.author = ? AND version.kept = 1`,
					author
				)
				.one().n ?? 0
		);
	}

	private itemsOf(author: string): number {
		return this.sql
			.exec<{ n: number }>('SELECT COUNT(*) AS n FROM item WHERE author = ?', author)
			.one().n;
	}

	/** Publishes as `author`: an item of theirs, of a team they are on, or one they work on. */
	async publish(
		author: string,
		authorName: string,
		item: WorkshopPublishRequest,
		now: number
	): Promise<WorkshopPublishResult> {
		const missing = item.needs.some((need) => !this.row(need));
		if (missing) return { ok: false, reason: 'needs-missing' };
		// Whose item it is: a new version's owner stays, whoever publishes it, and a new item is a
		// team's when it goes up as one the account is on.
		const row = item.id === undefined ? undefined : this.row(item.id);
		if (item.id !== undefined && !row) return { ok: false, reason: 'not-found' };
		if (row && !this.role(row, author)) return { ok: false, reason: 'not-yours' };
		if (row && row.kind !== item.kind) return { ok: false, reason: 'kind-changed' };
		const team =
			item.as === undefined
				? undefined
				: teamsOf(this.sql, author).find((other) => other.name === item.as);
		if (item.as !== undefined && !team) return { ok: false, reason: 'not-yours' };
		const owner = row?.author ?? team?.account ?? author;
		const ownerName =
			owner === author ? authorName : (row?.author_name ?? team?.name ?? authorName);
		const body = JSON.stringify(
			item.tests === undefined ? { file: item.file } : { file: item.file, tests: item.tests }
		);
		if (this.bytesHeld(owner) + body.length > MAX_BYTES_PER_AUTHOR) {
			return { ok: false, reason: 'full' };
		}
		const shared = [
			item.name,
			item.about,
			item.game ?? null,
			item.players ? JSON.stringify(item.players) : null,
			JSON.stringify(item.tags),
			ownerName,
			item.listed ? 1 : 0,
			JSON.stringify(item.needs),
			JSON.stringify(itemFacets(item.kind, item.file))
		];

		let id = item.id;
		let version = 1;
		if (id === undefined || !row) {
			if (this.itemsOf(owner) >= MAX_ITEMS_PER_AUTHOR) return { ok: false, reason: 'full' };
			do id = newId();
			while (this.row(id));
			this.sql.exec(
				`INSERT INTO item (id, kind, name, about, game, players, tags, author_name, listed,
					needs, facets, author, version, published, updated)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
				id,
				item.kind,
				...shared,
				owner,
				now,
				now
			);
		} else {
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
			`INSERT INTO version (item, version, at, notes, checksum, kept, bytes, by_name)
				VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
			id,
			version,
			now,
			item.notes,
			item.checksum,
			body.length,
			authorName
		);
		// Older versions keep their notes; only the newest few keep their files and tests.
		const old = this.sql
			.exec<{ version: number }>(
				'SELECT version FROM version WHERE item = ? AND version <= ? AND kept = 1',
				id,
				version - KEPT_FILES
			)
			.toArray();
		if (old.length) {
			await this.files.delete(old.map((v) => fileKey(id, v.version)));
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

	/** Writes or changes an account's review; never of an item it works on, or a hidden one. */
	async review(
		account: string,
		authorName: string,
		id: string,
		review: WorkshopReviewRequest,
		now: number
	): Promise<WorkshopReviews | 'gone' | 'yours'> {
		const row = this.row(id);
		if (!row || row.hidden === 1) return 'gone';
		if (this.role(row, account)) return 'yours';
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
		return row && issueThread(this.sql, id, n, (by) => this.role(row, by) !== undefined, account);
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

	/** Closes an issue or opens it again: who works on the item, whoever opened it, or an admin. */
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
		if (!admin && !this.role(row, account) && account !== opener) return false;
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

	/** Takes an item down, with its versions, favourites, reviews and issues: for whoever manages it, or an admin. */
	async remove(author: string, id: string, admin = false): Promise<boolean> {
		const row = this.row(id);
		if (!row || (!managesItem(this.role(row, author)) && !admin)) return false;
		await this.drop(id);
		return true;
	}

	/** An admin hides an item after a report, or shows it again; false when it is gone. */
	async hide(id: string, hidden: boolean): Promise<boolean> {
		if (!this.row(id)) return false;
		this.sql.exec('UPDATE item SET hidden = ? WHERE id = ?', hidden ? 1 : 0, id);
		return true;
	}

	/** `name` is the account's username now, which its places take on. */
	async mine(account: string, name: string | null): Promise<WorkshopMine> {
		if (name !== null) renamePerson(this.sql, { account, name });
		const published = this.sql
			.exec<ItemRow>('SELECT * FROM item WHERE author = ? ORDER BY updated DESC', account)
			.toArray()
			.map(toItem);
		return {
			published,
			shared: this.sql
				.exec<ItemRow>(
					`SELECT item.* FROM item WHERE author <> ?1 AND EXISTS (SELECT 1 FROM person
						WHERE person.account = ?1 AND person.accepted = 1
							AND person.place IN ('item:' || item.id, 'team:' || item.author))
						ORDER BY updated DESC`,
					account
				)
				.toArray()
				.map(toItem),
			favourites: this.sql
				.exec<{ item: string }>('SELECT item FROM favourite WHERE account = ?', account)
				.toArray()
				.map((row) => row.item),
			teams: teamsOf(this.sql, account).map((team) => team.name),
			invitations: this.invitations(account),
			collaborators: Object.fromEntries(
				published.flatMap(({ id }) => {
					const people = peopleAt(this.sql, itemPlace(id), false);
					return people.length ? [[id, people.map((person) => person.name)]] : [];
				})
			)
		};
	}

	/** What an account is asked to join and hasn't answered: teams, then items not hidden. */
	private invitations(account: string): WorkshopInvitation[] {
		const items = this.sql
			.exec<{ id: string; name: string; kind: string; from_name: string }>(
				`SELECT item.id, item.name, item.kind, person.from_name FROM person
					JOIN item ON person.place = 'item:' || item.id
					WHERE person.account = ? AND person.accepted = 0 AND item.hidden = 0
					ORDER BY person.at DESC`,
				account
			)
			.toArray();
		return [
			...teamsOf(this.sql, account, false).map(({ name }) => ({ from: name, team: name })),
			...items.map(({ id, name, kind, from_name }) => ({
				from: from_name,
				item: { id, name, kind: kind as WorkshopItem['kind'] }
			}))
		];
	}

	/** Invites, removes or hands over: the owner and their team, and handing over the owner alone. */
	async changePeople(
		by: Named,
		id: string,
		change: PeopleChange,
		invitee: Named | undefined,
		now: number
	): Promise<PeopleResult | 'gone'> {
		const row = this.row(id);
		const role = row && this.role(row, by.account);
		if (!row || !managesItem(role)) return 'gone';
		if (change.action === 'hand-over') {
			if (role !== 'owner') return 'gone';
			const refused = this.handOver(row, change.name, now);
			if (refused) return { ok: false, reason: refused };
			// They are a collaborator now, who doesn't see who is invited.
			return { ok: true, people: peopleAt(this.sql, itemPlace(id), false) };
		}
		// Someone who works on it already, as its owner or on their team, needs no invitation.
		if (change.action === 'invite' && invitee && this.role(row, invitee.account)) {
			return { ok: false, reason: 'already' };
		}
		return this.change(itemPlace(id), by, change, invitee, now);
	}

	/** Gives an item to one of its collaborators; its owner stays on as a collaborator. */
	private handOver(row: ItemRow, name: string, now: number): PeopleRefusal | undefined {
		const at = itemPlace(row.id);
		const next = personAt(this.sql, at, name);
		if (!next) return 'not-found';
		const bytes = this.sql
			.exec<{ n: number | null }>(
				'SELECT SUM(bytes) AS n FROM version WHERE item = ? AND kept = 1',
				row.id
			)
			.one().n;
		const full =
			this.itemsOf(next.account) >= MAX_ITEMS_PER_AUTHOR ||
			this.bytesHeld(next.account) + (bytes ?? 0) > MAX_BYTES_PER_AUTHOR;
		if (full) return 'full';
		removeNamed(this.sql, at, name);
		place(this.sql, at, { account: row.author, name: row.author_name }, now);
		this.sql.exec(
			'UPDATE item SET author = ?, author_name = ? WHERE id = ?',
			next.account,
			next.name,
			row.id
		);
		return undefined;
	}

	private change(
		at: ReturnType<typeof itemPlace>,
		by: Named,
		{ action, name }: PeopleChange,
		invitee: Named | undefined,
		now: number
	): PeopleResult {
		const refused =
			action === 'remove'
				? removeNamed(this.sql, at, name)
					? undefined
					: 'not-found'
				: invitee
					? invite(this.sql, at, invitee, by.name, now)
					: 'not-found';
		return refused
			? { ok: false, reason: refused }
			: { ok: true, people: peopleAt(this.sql, at, true) };
	}

	/** Who is on the account's own team, invited ones too. */
	async team(account: string): Promise<WorkshopPerson[]> {
		return peopleAt(this.sql, teamPlace(account), true);
	}

	async changeTeam(
		by: Named,
		change: PeopleChange,
		invitee: Named | undefined,
		now: number
	): Promise<PeopleResult> {
		renamePerson(this.sql, by);
		if (invitee?.account === by.account) return { ok: false, reason: 'already' };
		return this.change(teamPlace(by.account), by, change, invitee, now);
	}

	/** Accepts, declines or leaves an item or a team; false when the account wasn't asked. */
	async answer(account: string, answer: InvitationAnswer): Promise<boolean> {
		if ('item' in answer) {
			return answerAt(this.sql, itemPlace(answer.item), account, answer.accept);
		}
		const team = [...teamsOf(this.sql, account, false), ...teamsOf(this.sql, account)].find(
			({ name }) => name === answer.team
		);
		return team ? answerAt(this.sql, teamPlace(team.account), account, answer.accept) : false;
	}

	/** A deleted account: its items, team, favourites, reviews and issues go, and it works on nothing. */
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
		forgetPerson(this.sql, account);
	}

	private async drop(id: string): Promise<void> {
		const kept = this.sql
			.exec<{ version: number }>('SELECT version FROM version WHERE item = ? AND kept = 1', id)
			.toArray();
		if (kept.length) await this.files.delete(kept.map((v) => fileKey(id, v.version)));
		this.sql.exec('DELETE FROM item WHERE id = ?', id);
		this.sql.exec('DELETE FROM version WHERE item = ?', id);
		this.sql.exec('DELETE FROM favourite WHERE item = ?', id);
		this.sql.exec('DELETE FROM review WHERE item = ?', id);
		dropIssues(this.sql, id);
		clearPlace(this.sql, itemPlace(id));
	}
}
