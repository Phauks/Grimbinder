/**
 * The Workshop's items (src/lib/core/workshop/workshop.ts): one object in the shared data
 * Worker (worker/data-service.ts), so production and every preview publish to and search one
 * list. Each item keeps its versions' notes, its download count and who favourited it; the files
 * and tests of its newest few versions are in R2 (Trevor, 2026-12-18: "workshop in R2"), so the
 * object holds rows only and never nears its own size limit (security review W4). Authors are kept by account id, with the username they had when they
 * last published for Search to show.
 */
import {
	DELETED_AUTHOR,
	allNeeds,
	itemFacets,
	KEPT_FILES,
	MAX_ITEMS_PER_AUTHOR,
	type WorkshopDownload,
	type WorkshopItem,
	type WorkshopMine,
	type WorkshopPage,
	type WorkshopPublishRequest,
	type WorkshopPublishResult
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
	type WorkshopPerson
} from '../src/lib/core/workshop/workshop-people.ts';
import {
	dropOldFiles,
	putBackItems,
	retireFiles,
	saveWorkshop,
	type ItemSummary,
	type RetiredFile
} from './copies/workshop.ts';
import type { WorkshopApi, WorkshopWritten } from './workshop-api.ts';
import {
	deleteFromIssue,
	dropIssues,
	forgetIssues,
	issueOpener,
	issuesBy,
	issuesOf,
	issueThread,
	openIssue,
	replyTo,
	setIssueOpen
} from './workshop-issues.ts';
import { accessColumns, accessOf, type ItemRow, newId, toItem } from './workshop-item.ts';
import {
	betaCodeOf,
	betasOf,
	type Details,
	needsPrivate,
	opened,
	type Opened,
	type Reader,
	release,
	setVersion,
	share,
	stateAi,
	versionsOf
} from './workshop-share.ts';
import { fileKey, openTables } from './workshop-tables.ts';
import type { AiPart, AiStatement } from '../src/lib/core/workshop/workshop-ai.ts';
import type { ShareChange, ShareResult } from '../src/lib/core/workshop/workshop-share.ts';
import {
	answerAt,
	clearPlace,
	forgetPerson,
	invite,
	itemPlace,
	type Named,
	peopleAt,
	personAt,
	place,
	removeNamed,
	renamePerson,
	teamPlace,
	teamsOf
} from './workshop-people.ts';
import { bytesHeld, itemBytes, whoseRoom, type TakesRoom } from './workshop-room.ts';
import { WorkshopSales, type SalesHere } from './workshop-sales.ts';
import { count, withLately } from './workshop-lately.ts';
import { deleteReview, reviewsBy, reviewsOf, writeReview } from './workshop-reviews.ts';

/** The data Worker's R2 bucket of Workshop files (wrangler.data.jsonc). */
interface FilesEnv {
	WORKSHOP_FILES: R2Bucket;
	/** Where the rows are copied every night (worker/copies/). */
	COPIES: R2Bucket;
}

/** The most items Search gets at once. */
const LIST_LIMIT = 1000;

export class Workshop extends WorkshopSales implements WorkshopApi {
	private readonly files: R2Bucket;
	private readonly copies: R2Bucket;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env & FilesEnv) {
		super(ctx, env);
		this.files = env.WORKSHOP_FILES;
		this.copies = env.COPIES;
		const moving = openTables(this.sql, this.files);
		if (moving) void ctx.blockConcurrencyWhile(moving);
	}

	/** An item priced in pretend money shows only where that is what pays: previews share the list. */
	async list(here?: SalesHere): Promise<WorkshopItem[]> {
		const rows = this.sql.exec<ItemRow>(
			`SELECT * FROM item WHERE listed = 1 AND hidden = 0 AND withdrawn = 0
				AND (price IS NULL OR price_by NOT LIKE '%-test' OR price_by = ?)
				ORDER BY downloads DESC, updated DESC LIMIT ?`,
			here?.provider ?? null,
			LIST_LIMIT
		);
		return withLately(this.sql, rows.toArray().map(toItem));
	}

	/** What `reader` may do with an item; undefined when it is gone or not theirs to open. */
	private open(row: ItemRow | undefined, reader: Reader): Opened | undefined {
		if (!row) return undefined;
		// One taken down after it was sold is there for its buyers alone, and for admins.
		if (row.withdrawn === 1) {
			const there = reader.admin || (row.hidden === 0 && this.keeps(row, reader.account));
			return there ? { tester: false } : undefined;
		}
		return opened(this.sql, row, this.role(row, reader.account), reader);
	}

	/** Whether `reader` may open the item: asked before they favourite, review or write on it. */
	async opens(id: string, reader: Reader): Promise<boolean> {
		return this.open(this.row(id), reader) !== undefined;
	}

	/** A hidden item's page is only for who works on it and admins. */
	async page(id: string, reader: Reader = {}, here?: SalesHere): Promise<WorkshopPage | undefined> {
		const row = this.row(id);
		const may = this.open(row, reader);
		if (!row || !may) return undefined;
		const { role, tester } = may;
		const { account } = reader;
		const rows = new Map<string, ItemRow | undefined>();
		const needsOf = (need: string) => {
			if (!rows.has(need)) rows.set(need, this.row(need));
			const found = rows.get(need);
			return found ? (JSON.parse(found.needs) as string[]) : undefined;
		};
		// One kept to added people since stays out of sight for anyone else.
		const needs = allNeeds(id, needsOf)
			.map((need) => rows.get(need) as ItemRow)
			.filter((need) => this.open(need, { ...reader, code: undefined }));
		const sales = this.itemSales(row, needs, reader, here);
		const favourite =
			account !== undefined &&
			this.sql.exec('SELECT 1 FROM favourite WHERE account = ? AND item = ?', account, id).toArray()
				.length > 0;
		return {
			item: toItem(row),
			versions: versionsOf(this.sql, id, tester),
			needs: needs.map(toItem),
			favourite,
			...(role ? { role } : {}),
			people: peopleAt(this.sql, itemPlace(id), managesItem(role)),
			tester,
			...(managesItem(role) ? { betaCode: betaCodeOf(row) } : {}),
			reviews: reviewsOf(this.sql, id, account),
			issues: issuesOf(this.sql, id),
			hidden: row.hidden === 1,
			...(sales ? { sales } : {})
		};
	}

	/** The newest version's file, or a kept older one's, counted as a download. */
	async download(
		id: string,
		version?: number,
		reader: Reader = {}
	): Promise<WorkshopDownload | 'buy' | undefined> {
		const found = await this.file(id, version, reader);
		if (found && found !== 'buy') count(this.sql, 'downloads', id);
		return found;
	}

	/**
	 * The newest version's file, or a kept older one's (version locking), not counted: a look
	 * before downloading. None while it is hidden, for a version whose file is no longer kept, or
	 * for a beta version unless `reader` tests it; `buy` when they have to buy it first.
	 */
	async file(
		id: string,
		version?: number,
		reader: Reader = {}
	): Promise<WorkshopDownload | 'buy' | undefined> {
		const row = this.row(id);
		const may = this.open(row, reader);
		if (!row || !may) return undefined;
		if (row.hidden === 0 && this.mustBuy(row, reader)) return 'buy';
		const found = this.sql
			.exec<{ version: number; checksum: string; limited: number }>(
				`SELECT version.version, version.checksum, version.beta OR item.people_only AS limited FROM item JOIN version
					ON version.item = item.id AND version.version = COALESCE(?, item.version)
					WHERE item.id = ? AND item.hidden = 0 AND version.kept = 1 AND version.beta <= ?`,
				version ?? null,
				id,
				may.tester ? 1 : 0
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
			...(found.limited || row.price !== null ? { limited: true as const } : {}),
			...(row.price === null ? {} : { paid: true as const }),
			checksum: found.checksum
		};
	}

	/** The bytes of kept files an account's items hold. */
	async bytesOf(account: string): Promise<number> {
		return bytesHeld(this.sql, account);
	}

	async whoseRoom(change: TakesRoom): Promise<string | undefined> {
		return whoseRoom(this.sql, change);
	}

	private itemsOf(author: string): number {
		return this.sql
			.exec<{ n: number }>(
				'SELECT COUNT(*) AS n FROM item WHERE author = ? AND withdrawn = 0',
				author
			)
			.one().n;
	}

	/**
	 * Publishes as `author`: an item of theirs, of a team they are on, or one they work on. Its
	 * owner's items may hold `room` bytes at once (security review W4; storage-room.ts).
	 */
	async publish(
		author: string,
		authorName: string,
		item: WorkshopPublishRequest,
		now: number,
		room: number,
		/** The provider a price it names sells through. */
		provider = ''
	): Promise<WorkshopPublishResult> {
		const missing = item.needs.some((need) => !this.open(this.row(need), { account: author }));
		if (missing) return { ok: false, reason: 'needs-missing' };
		// Whose item it is: a new version's owner stays, whoever publishes it, and a new item is a
		// team's when it goes up as one the account is on.
		const row = item.id === undefined ? undefined : this.row(item.id);
		if (item.id !== undefined && (!row || row.withdrawn === 1))
			return { ok: false, reason: 'not-found' };
		const role = row && this.role(row, author);
		if (row && !role) return { ok: false, reason: 'not-yours' };
		if (row && row.kind !== item.kind) return { ok: false, reason: 'kind-changed' };
		const team =
			item.as === undefined
				? undefined
				: teamsOf(this.sql, author).find((other) => other.name === item.as);
		if (item.as !== undefined && !team) return { ok: false, reason: 'not-yours' };
		// Who it shows to is for whoever manages it; a collaborator's version leaves it as it was.
		const access = row && !managesItem(role) ? accessOf(row) : item.access;
		if (access !== 'people' && needsPrivate(item.needs, (need) => this.row(need))) {
			return { ok: false, reason: 'needs-private' };
		}
		// So is what it costs.
		const price =
			row && (item.price === undefined || !managesItem(role)) ? row.price : (item.price ?? null);
		if (price !== null && this.notForSale(item.kind, item.game ?? null, item.needs)) {
			return { ok: false, reason: 'not-for-sale' };
		}
		const owner = row?.author ?? team?.account ?? author;
		const ownerName =
			owner === author ? authorName : (row?.author_name ?? team?.name ?? authorName);
		const body = JSON.stringify(
			item.tests === undefined ? { file: item.file } : { file: item.file, tests: item.tests }
		);
		if (bytesHeld(this.sql, owner) + body.length > room) {
			return { ok: false, reason: 'no-room' };
		}
		const details: Details = [
			item.name,
			item.about,
			item.game ?? null,
			item.players ? JSON.stringify(item.players) : null,
			JSON.stringify(item.tags),
			JSON.stringify(item.needs),
			JSON.stringify(itemFacets(item.kind, item.file)),
			JSON.stringify({ parts: item.ai } satisfies AiStatement)
		];

		let id = item.id;
		let version = 1;
		const beta = row !== undefined && item.beta === true;
		if (id === undefined || !row) {
			if (this.itemsOf(owner) >= MAX_ITEMS_PER_AUTHOR) return { ok: false, reason: 'full' };
			do id = newId();
			while (this.row(id));
			this.sql.exec(
				`INSERT INTO item (id, kind, name, about, game, players, tags, needs, facets, ai,
					author_name, listed, people_only, author, version, published, updated)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
				id,
				item.kind,
				...details,
				ownerName,
				...accessColumns(access),
				owner,
				now,
				now
			);
		} else {
			version = this.newest(id) + 1;
			this.sql.exec(
				'UPDATE item SET author_name = ?, listed = ?, people_only = ? WHERE id = ?',
				ownerName,
				...accessColumns(access),
				id
			);
			// A beta changes nothing on the item until it is released.
			if (!beta) setVersion(this.sql, id, version, details, now);
		}
		if (price !== (row?.price ?? null)) this.writePrice(id, price, provider);
		await this.files.put(fileKey(id, version), body);
		this.sql.exec(
			`INSERT INTO version (item, version, at, notes, checksum, kept, bytes, by_name, beta, details)
				VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
			id,
			version,
			now,
			item.notes,
			item.checksum,
			body.length,
			authorName,
			beta ? 1 : 0,
			beta ? JSON.stringify(details) : null
		);
		// Older versions keep their notes; only the newest few keep their files and tests, and the
		// one everyone gets does however many betas came after it.
		const everyones = this.row(id)?.version ?? version;
		const old = this.keptFiles(id, version - KEPT_FILES, everyones);
		if (old.length) {
			await retireFiles(this.ctx.storage, this.files, author, old, now);
			this.sql.exec(
				`UPDATE version SET kept = 0, bytes = 0, checksum = NULL
					WHERE item = ? AND version <= ? AND version <> ?`,
				id,
				version - KEPT_FILES,
				everyones
			);
		}
		return { ok: true, id, version };
	}

	/** The number of an item's newest version, a beta or not. */
	private newest(id: string): number {
		return this.sql
			.exec<{ n: number }>('SELECT MAX(version) AS n FROM version WHERE item = ?', id)
			.one().n;
	}

	/** Releases a beta version to everyone, for whoever works on the item; false when it can't be. */
	async release(account: string, id: string, version: number, now: number): Promise<boolean> {
		const row = this.row(id);
		if (!row || !this.role(row, account)) return false;
		return release(this.sql, row, (other) => this.row(other), version, now);
	}

	/** Changes who an item shows to, or its beta code, for whoever manages it. */
	async share(account: string, id: string, change: ShareChange): Promise<ShareResult | undefined> {
		const row = this.row(id);
		if (!row || !managesItem(this.role(row, account))) return undefined;
		return share(this.sql, id, (other) => this.row(other), change);
	}

	/** Says whether AI was used, for whoever works on the item; an admin's stays until an admin's. */
	async stateAi(account: string, id: string, parts: AiPart[], admin = false): Promise<boolean> {
		const row = this.row(id);
		if (!row || (!admin && !this.role(row, account))) return false;
		return stateAi(this.sql, id, parts, admin);
	}

	/** Someone entered an item's beta code; false when it isn't the one. */
	async enterCode(id: string, code: string): Promise<boolean> {
		return (
			this.sql.exec(
				'UPDATE item SET code_uses = code_uses + 1 WHERE id = ? AND beta_code = ? AND hidden = 0',
				id,
				code
			).rowsWritten > 0
		);
	}

	/** Adds or takes away one favourite; the item's new count, or undefined when it is gone. */
	async favourite(account: string, id: string, on: boolean): Promise<number | undefined> {
		if (!this.row(id)) return undefined;
		const had =
			this.sql.exec('SELECT 1 FROM favourite WHERE account = ? AND item = ?', account, id).toArray()
				.length > 0;
		if (on && !had) {
			this.sql.exec('INSERT INTO favourite (account, item) VALUES (?, ?)', account, id);
			count(this.sql, 'favourites', id);
		} else if (!on && had) {
			this.sql.exec('DELETE FROM favourite WHERE account = ? AND item = ?', account, id);
			count(this.sql, 'favourites', id, -1);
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
		const version = Math.min(review.version, this.newest(id));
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
		const version = Math.min(issue.version, this.newest(id));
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
		await this.takeDown(row, admin && !managesItem(this.role(row, author)));
		return true;
	}

	/** An admin hides an item after a report, or shows it again; false when it is gone. */
	async hide(id: string, hidden: boolean): Promise<boolean> {
		if (!this.row(id)) return false;
		this.sql.exec('UPDATE item SET hidden = ? WHERE id = ?', hidden ? 1 : 0, id);
		return true;
	}

	/** `name` is the account's username now, which its places take on. */
	async mine(account: string, name: string | null, here?: SalesHere): Promise<WorkshopMine> {
		if (name !== null) renamePerson(this.sql, { account, name });
		const published = this.sql
			.exec<ItemRow>(
				'SELECT * FROM item WHERE author = ? AND withdrawn = 0 ORDER BY updated DESC',
				account
			)
			.toArray()
			.map(toItem);
		return {
			published,
			shared: this.sql
				.exec<ItemRow>(
					`SELECT item.* FROM item WHERE author <> ?1 AND withdrawn = 0 AND EXISTS (SELECT 1 FROM person
						WHERE person.account = ?1 AND person.accepted = 1 AND person.role = 'collaborator'
							AND person.place IN ('item:' || item.id, 'team:' || item.author))
						ORDER BY updated DESC`,
					account
				)
				.toArray()
				.map(toItem),
			given: this.sql
				.exec<ItemRow>(
					`SELECT item.* FROM item JOIN person ON person.place = 'item:' || item.id
						WHERE person.account = ? AND person.role <> 'collaborator' AND item.hidden = 0
							AND item.withdrawn = 0
						ORDER BY item.updated DESC`,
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
			betas: betasOf(this.sql, account),
			collaborators: Object.fromEntries(
				published.flatMap(({ id }) => {
					const people = peopleAt(this.sql, itemPlace(id), false);
					return people.length ? [[id, people.map((person) => person.name)]] : [];
				})
			),
			bought: this.boughtBy(account, here),
			...(here ? { selling: this.sellerInfo(account, here) } : {})
		};
	}

	async written(account: string): Promise<WorkshopWritten> {
		return { reviews: reviewsBy(this.sql, account), issues: issuesBy(this.sql, account) };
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
		now: number,
		room = 0
	): Promise<PeopleResult | 'gone'> {
		const row = this.row(id);
		const role = row && this.role(row, by.account);
		if (!row || !managesItem(role)) return 'gone';
		if (change.action === 'hand-over') {
			if (role !== 'owner') return 'gone';
			const refused = this.handOver(row, change.name, now, room);
			if (refused) return { ok: false, reason: refused };
			// They are a collaborator now, who doesn't see who is invited.
			return { ok: true, people: peopleAt(this.sql, itemPlace(id), false) };
		}
		// Its owner and their team already do anything with it.
		if (change.action === 'invite' && invitee && managesItem(this.role(row, invitee.account))) {
			return { ok: false, reason: 'already' };
		}
		return this.change(itemPlace(id), by, change, invitee, now);
	}

	/** Gives an item to one of its collaborators; its owner stays on as a collaborator. */
	private handOver(
		row: ItemRow,
		name: string,
		now: number,
		room: number
	): PeopleRefusal | undefined {
		const at = itemPlace(row.id);
		const next = personAt(this.sql, at, name);
		if (!next) return 'not-found';
		const full =
			this.itemsOf(next.account) >= MAX_ITEMS_PER_AUTHOR ||
			bytesHeld(this.sql, next.account) + itemBytes(this.sql, row.id) > room;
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
		{ action, name, role = 'collaborator' }: PeopleChange,
		invitee: Named | undefined,
		now: number
	): PeopleResult {
		const refused =
			action === 'remove'
				? removeNamed(this.sql, at, name)
					? undefined
					: 'not-found'
				: invitee
					? invite(this.sql, at, invitee, role, by.name, now)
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
		for (const { id } of own) {
			const row = this.row(id);
			if (row) await this.takeDown(row, false);
		}
		this.sql.exec(
			`UPDATE item SET author = '', author_name = ? WHERE author = ?`,
			DELETED_AUTHOR,
			account
		);
		this.forgetSales(account);
		const favourited = this.sql
			.exec<{ item: string }>('SELECT item FROM favourite WHERE account = ?', account)
			.toArray();
		for (const { item } of favourited) count(this.sql, 'favourites', item, -1);
		this.sql.exec('DELETE FROM favourite WHERE account = ?', account);
		this.sql.exec('DELETE FROM review WHERE account = ?', account);
		forgetIssues(this.sql, account);
		forgetPerson(this.sql, account);
	}

	/** The kept files of an item's versions, up to version `last` and without version `but`. */
	private keptFiles(id: string, last = Number.MAX_SAFE_INTEGER, but = 0): RetiredFile[] {
		return this.sql
			.exec<{ version: number; bytes: number }>(
				`SELECT version, bytes FROM version
					WHERE item = ? AND version <= ? AND version <> ? AND kept = 1`,
				id,
				last,
				but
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

	/**
	 * Takes an item out of the Workshop. One somebody bought only stops being sold, listed and
	 * worked on, and stays its buyers' to download; when an admin takes it down, nobody downloads it
	 * any more either, and its row stays for its refunds.
	 */
	private async takeDown(row: ItemRow, byAdmin: boolean): Promise<void> {
		if (!this.sold(row.id, Date.now())) return this.drop(row.id);
		this.sql.exec(
			`UPDATE item SET withdrawn = 1, listed = 0, beta_code = NULL, hidden = MAX(hidden, ?)
				WHERE id = ?`,
			byAdmin ? 1 : 0,
			row.id
		);
		clearPlace(this.sql, itemPlace(row.id));
	}

	private async drop(id: string): Promise<void> {
		const { ctx, files } = this;
		const author = this.row(id)?.author ?? '';
		await retireFiles(ctx.storage, files, author, this.keptFiles(id), Date.now());
		this.sql.exec('DELETE FROM item WHERE id = ?', id);
		this.sql.exec('DELETE FROM version WHERE item = ?', id);
		this.sql.exec('DELETE FROM favourite WHERE item = ?', id);
		this.sql.exec('DELETE FROM lately WHERE item = ?', id);
		this.sql.exec('DELETE FROM review WHERE item = ?', id);
		this.sql.exec('DELETE FROM sale WHERE item = ?', id);
		dropIssues(this.sql, id);
		clearPlace(this.sql, itemPlace(id));
	}
}
