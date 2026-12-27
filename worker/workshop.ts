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
	type WorkshopPerson,
	type WorkshopRole
} from '../src/lib/core/workshop/workshop-people.ts';
import { dropOldFiles, saveWorkshop, type ItemSummary } from './copies/workshop.ts';
import type { WorkshopApi, WorkshopWritten } from './workshop-api.ts';
import { listedGameNames, type NamesRead } from './workshop-game-names.ts';
import { listedOutside, type OutsideRead } from './workshop-outside.ts';
import { madeBy, writtenBy } from './workshop-written.ts';
import type { BlockedWork } from '../src/lib/core/workshop/workshop-blocked.ts';
import { forgetFollows, isFollowing, newFromFollowed, setFollow } from './workshop-follows.ts';
import {
	deleteFromIssue,
	dropIssues,
	forgetIssues,
	issueOpener,
	issuesOf,
	issueThread,
	openIssue,
	replyTo,
	setIssueOpen
} from './workshop-issues.ts';
import { accessColumns, accessOf, type ItemRow, newId, toItem, toListed } from './workshop-item.ts';
import {
	bytesAdded,
	dropItem,
	keepPictures,
	openStores,
	putBackCopied,
	readPicture,
	readSent,
	retireOldVersions,
	retirePictures,
	type ServedPicture,
	type Stores
} from './workshop-files.ts';
import {
	betaCodeOf,
	detailsOf,
	needsPrivate,
	opened,
	type Opened,
	type Reader,
	release,
	setVersion,
	share,
	stateAi
} from './workshop-share.ts';
import type { CreditAnswer, CreditedAccount } from '../src/lib/core/workshop/credited-accounts.ts';
import {
	answerCredit,
	clearCredited,
	creditedOn,
	forgetCredited,
	forgetName,
	isCredited,
	keepCredited,
	pruneCredited,
	renameCredited,
	whoRefused,
	type FoundAccount
} from './workshop-credited.ts';
import { creditsAt, creditsTakenOff, takeOff } from './workshop-credits.ts';
import { fileKey } from './workshop-tables.ts';
import { FIRST_VERSION, nextVersion } from '../src/lib/core/workshop/workshop-version.ts';
import type { AiPart } from '../src/lib/core/workshop/workshop-ai.ts';
import {
	type ItemLanguages,
	withWords
} from '../src/lib/core/workshop/languages/item-languages.ts';
import type { ShareChange, ShareResult } from '../src/lib/core/workshop/workshop-share.ts';
import {
	answerInvitation,
	changePlace,
	clearPlace,
	forgetPerson,
	itemPlace,
	type Named,
	peopleAt,
	personAt,
	place,
	removeNamed,
	renamePerson,
	teamPlace,
	teamsOf,
	worksAt
} from './workshop-people.ts';
import { bytesHeld, itemBytes, whoseRoom, type TakesRoom } from './workshop-room.ts';
import {
	countDownload,
	forgetFavourites,
	numbersOf,
	setFavourite,
	withLately
} from './workshop-daily.ts';
import { mineOf, worksOn } from './workshop-mine.ts';
import type { WorkshopNumbers } from '../src/lib/core/workshop/workshop-numbers.ts';
import {
	changeCount,
	dropCounts,
	dropPrivateCounts,
	statsOf,
	stopCounting
} from './workshop-achievements.ts';
import { addVersion, keptVersion, newerThan, versionsOf } from './workshop-versions.ts';
import type {
	AchievementStats,
	Counted,
	CountRequest
} from '../src/lib/core/workshop/workshop-achievements.ts';
import { deleteReview, reviewsOf, writeReview } from './workshop-reviews.ts';

/** The data Worker's R2 bucket of Workshop files (wrangler.data.jsonc). */
interface FilesEnv {
	WORKSHOP_FILES: R2Bucket;
	/** Where the rows are copied every night (worker/copies/). */
	COPIES: R2Bucket;
}

/** The most items Search gets at once. */
const LIST_LIMIT = 1000;

export class Workshop extends DurableObject implements WorkshopApi {
	private readonly sql: SqlStorage;
	private readonly files: R2Bucket;
	private readonly copies: R2Bucket;
	/** The version of an item being published now, by the item, which the next one waits for. */
	private readonly publishing = new Map<string, Promise<unknown>>();

	constructor(ctx: DurableObjectState, env: Cloudflare.Env & FilesEnv) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.files = env.WORKSHOP_FILES;
		this.copies = env.COPIES;
		void ctx.blockConcurrencyWhile(() => openStores(this.stores));
	}

	private get stores(): Stores {
		return { storage: this.ctx.storage, files: this.files };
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

	/** Both read once per version while the object is awake. */
	private readonly namesRead: NamesRead = new Map();
	private readonly outsideRead: OutsideRead = new Map();

	async gameNames(): ReturnType<WorkshopApi['gameNames']> {
		return listedGameNames(this.sql, this.files, this.namesRead);
	}
	async outside(): ReturnType<WorkshopApi['outside']> {
		return listedOutside(this.sql, this.files, this.outsideRead);
	}

	async list(): Promise<WorkshopItem[]> {
		const rows = this.sql.exec<ItemRow>(
			'SELECT * FROM item WHERE listed = 1 AND hidden = 0 ORDER BY downloads DESC, updated DESC LIMIT ?',
			LIST_LIMIT
		);
		return withLately(this.sql, rows.toArray().map(toListed));
	}

	/** What `reader` may do with an item; undefined when it is gone or not theirs to open. */
	private open(row: ItemRow | undefined, reader: Reader): Opened | undefined {
		return row && opened(this.sql, row, this.role(row, reader.account), reader);
	}

	/** Whether `reader` may open the item: asked before they favourite, review or write on it. */
	async opens(id: string, reader: Reader): Promise<boolean> {
		return this.open(this.row(id), reader) !== undefined;
	}

	/** A hidden item's page is only for who works on it and admins. */
	async page(id: string, reader: Reader = {}): Promise<WorkshopPage | undefined> {
		const row = this.row(id);
		const may = this.open(row, reader);
		if (!row || !may) return undefined;
		const { role, tester } = may;
		const { account } = reader;
		const versions = versionsOf(this.sql, id, tester);
		const rows = new Map<string, ItemRow | undefined>();
		const needsOf = (need: string) => {
			if (!rows.has(need)) rows.set(need, this.row(need));
			const found = rows.get(need);
			return found ? (JSON.parse(found.needs) as string[]) : undefined;
		};
		// One kept to added people since stays out of sight for anyone else.
		const needs = allNeeds(id, needsOf)
			.map((need) => rows.get(need) as ItemRow)
			.filter((need) => this.open(need, { ...reader, code: undefined }))
			.map(toItem);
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
			credited: creditedOn(this.sql, id, role !== undefined),
			...(account !== undefined && isCredited(this.sql, id, account)
				? { creditsYou: true as const }
				: {}),
			tester,
			...(row.beta_code === null ? {} : { takesCode: true as const }),
			...(managesItem(role) ? { betaCode: betaCodeOf(row) } : {}),
			reviews: reviewsOf(this.sql, id, account),
			issues: issuesOf(this.sql, id),
			hidden: row.hidden === 1
		};
	}

	/**
	 * The newest version's file, or a kept older one's, counted as a download; `held` when the
	 * device already had the item.
	 */
	async download(
		id: string,
		version?: number,
		reader: Reader = {},
		held = false
	): Promise<WorkshopDownload | undefined> {
		const found = await this.file(id, version, reader);
		if (found) countDownload(this.sql, id, found.version, held);
		return found;
	}

	/** One item's numbers, for who works on it and admins; undefined for anyone else. */
	async itemNumbers(
		id: string,
		account: string,
		admin: boolean
	): Promise<WorkshopNumbers | undefined> {
		const row = this.row(id);
		if (!row || (!admin && !this.role(row, account))) return undefined;
		return numbersOf(this.sql, [toItem(row)]);
	}

	/** The numbers of every item the account published or works on, newest change first. */
	async numbers(account: string): Promise<WorkshopNumbers> {
		const { published, shared } = worksOn(this.sql, account);
		const works = [...published, ...shared].sort((a, b) => b.updated - a.updated);
		return numbersOf(this.sql, works);
	}

	/**
	 * The newest version's file, or a kept older one's (version locking), not counted: a look
	 * before downloading. None while it is hidden, for a version whose file is no longer kept, or
	 * for a beta version unless `reader` tests it.
	 */
	async file(
		id: string,
		version?: number,
		reader: Reader = {}
	): Promise<WorkshopDownload | undefined> {
		const row = this.row(id);
		const may = this.open(row, reader);
		if (!row || !may) return undefined;
		const found = keptVersion(this.sql, id, version, may.tester);
		if (!found) return undefined;
		const stored = await this.files.get(fileKey(id, found.version));
		if (!stored) return undefined;
		const { file, tests, languages } = (await stored.json()) as {
			file: unknown;
			tests?: unknown;
			languages?: ItemLanguages;
		};
		return {
			id,
			version: found.version,
			file,
			...(tests === undefined ? {} : { tests }),
			...(languages ? { languages } : {}),
			...creditsAt(this.sql, row, found.version),
			...(found.limited ? { limited: true as const } : {}),
			checksum: found.checksum
		};
	}

	/**
	 * One of an item's pictures. Its hash is only on pages the reader could open, so the address is
	 * enough, but a hidden item's show only to who works on it and admins.
	 */
	async picture(
		id: string,
		hash: string,
		{ account, admin = false }: Reader = {}
	): Promise<ServedPicture | undefined> {
		const row = this.row(id);
		const theirs = row !== undefined && this.role(row, account) !== undefined;
		if (!row || (row.hidden === 1 && !admin && !theirs)) return undefined;
		return readPicture(this.stores, row, hash, theirs);
	}

	/** The bytes of kept files and pictures an account's items hold. */
	async bytesOf(account: string): Promise<number> {
		return bytesHeld(this.sql, account);
	}

	async whoseRoom(change: TakesRoom): Promise<string | undefined> {
		return whoseRoom(this.sql, change);
	}

	private itemsOf(author: string): number {
		return this.sql
			.exec<{ n: number }>('SELECT COUNT(*) AS n FROM item WHERE author = ?', author)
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
		found: readonly FoundAccount[] = []
	): Promise<WorkshopPublishResult> {
		const publish = () => this.publishNow(author, authorName, item, now, room, found);
		if (item.id === undefined) return publish();
		// One version of an item at a time, so each is told of the one before it.
		const before = this.publishing.get(item.id);
		const mine = before ? before.then(publish, publish) : publish();
		this.publishing.set(item.id, mine);
		try {
			return await mine;
		} finally {
			if (this.publishing.get(item.id) === mine) this.publishing.delete(item.id);
		}
	}

	private async publishNow(
		author: string,
		authorName: string,
		item: WorkshopPublishRequest,
		now: number,
		room: number,
		found: readonly FoundAccount[]
	): Promise<WorkshopPublishResult> {
		const sent = await readSent(item.pictures);
		const missing = item.needs.some((need) => !this.open(this.row(need), { account: author }));
		if (missing) return { ok: false, reason: 'needs-missing' };
		// Whose item it is: a new version's owner stays, whoever publishes it, and a new item is a
		// team's when it goes up as one the account is on.
		const row = item.id === undefined ? undefined : this.row(item.id);
		if (item.id !== undefined && !row) return { ok: false, reason: 'not-found' };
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
		const owner = row?.author ?? team?.account ?? author;
		const ownerName =
			owner === author ? authorName : (row?.author_name ?? team?.name ?? authorName);
		const { file, tests, languages } = item;
		// A part the item doesn't have is left out.
		const body = JSON.stringify({ file, tests, languages: withWords(languages) });
		const added = sent && bytesAdded(this.sql, row?.id, sent);
		if (!sent || added === undefined) return { ok: false, reason: 'picture' };
		if (bytesHeld(this.sql, owner) + body.length + added > room) {
			return { ok: false, reason: 'no-room' };
		}
		if (row && creditsTakenOff(row, item.credits)) return { ok: false, reason: 'taken-off' };
		const refused = row && (await whoRefused(this.sql, row.id, found));
		if (refused) return { ok: false, reason: 'who', who: refused };
		const newer =
			row && item.over !== undefined && newerThan(this.sql, row.id, item.over, authorName);
		if (newer) return { ok: false, reason: 'newer', ...newer };
		const details = detailsOf(
			item,
			sent.names ? JSON.stringify(sent.names) : (row?.pictures ?? null),
			item.credits ? JSON.stringify(item.credits) : (row?.credits ?? null)
		);

		let id = item.id;
		let version = FIRST_VERSION;
		const beta = row !== undefined && item.beta === true;
		if (id === undefined || !row) {
			if (this.itemsOf(owner) >= MAX_ITEMS_PER_AUTHOR) return { ok: false, reason: 'full' };
			do id = newId();
			while (this.row(id));
			this.sql.exec(
				`INSERT INTO item (id, kind, name, about, game, players, tags, needs, facets, ai,
					languages, pictures, credits, author_name, listed, people_only, author, version, published,
					updated)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				id,
				item.kind,
				...details,
				ownerName,
				...accessColumns(access),
				owner,
				version,
				now,
				now
			);
		} else {
			version = nextVersion(this.newest(id), item.update);
			this.sql.exec(
				'UPDATE item SET author_name = ?, listed = ?, people_only = ? WHERE id = ?',
				ownerName,
				...accessColumns(access),
				id
			);
			// A beta changes nothing on the item until it is released.
			if (!beta) setVersion(this.sql, id, version, details, now);
		}
		dropPrivateCounts(this.sql, id);
		await this.files.put(fileKey(id, version), body);
		await keepPictures(this.stores, id, sent);
		const made = { version, at: now, bytes: body.length, by: authorName };
		addVersion(this.sql, id, item, made, beta ? details : undefined);
		if (item.credits && item.accounts) {
			keepCredited(this.sql, id, item.credits, item.accounts, found, author, now);
		}
		const kept = this.row(id);
		await retireOldVersions(this.stores, id, owner, kept?.version ?? version, now);
		if (kept) await retirePictures(this.stores, kept, now);
		if (kept) pruneCredited(this.sql, kept);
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
		if (!release(this.sql, row, (other) => this.row(other), version, now)) return false;
		const released = this.row(id) as ItemRow;
		await retirePictures(this.stores, released, now);
		pruneCredited(this.sql, released);
		return true;
	}

	/** Changes who an item shows to, or its beta code, for whoever manages it. */
	async share(account: string, id: string, change: ShareChange): Promise<ShareResult | undefined> {
		const row = this.row(id);
		if (!row || !managesItem(this.role(row, account))) return undefined;
		const shared = share(this.sql, id, (other) => this.row(other), change);
		dropPrivateCounts(this.sql, id);
		return shared;
	}

	/** Says whether AI was used, for whoever works on the item; an admin's stays until an admin's. */
	async stateAi(account: string, id: string, parts: AiPart[], admin = false): Promise<boolean> {
		const row = this.row(id);
		if (!row || (!admin && !this.role(row, account))) return false;
		return stateAi(this.sql, id, parts, admin);
	}

	/** An admin takes everyone called `name` off an item's credits; false when nobody is. */
	async uncredit(id: string, name: string): Promise<boolean> {
		const row = this.row(id);
		if (!row || !takeOff(this.sql, id, name, true)) return false;
		forgetName(this.sql, id, name);
		return true;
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
		setFavourite(this.sql, account, id, on);
		return this.row(id)?.favourites;
	}

	async achievementStats(
		items: string[],
		account: string | undefined,
		now: number
	): Promise<AchievementStats> {
		return statsOf(this.sql, items, account, now, async (id) => (await this.file(id))?.file);
	}

	async countAchievements(account: string, change: CountRequest, now: number): Promise<Counted> {
		return changeCount(this.sql, account, change, now);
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
		await this.drop(id);
		return true;
	}

	/** An admin hides an item after a report, or shows it again; false when it is gone. */
	async hide(id: string, hidden: boolean): Promise<boolean> {
		if (!this.row(id)) return false;
		this.sql.exec('UPDATE item SET hidden = ? WHERE id = ?', hidden ? 1 : 0, id);
		return true;
	}

	/** An admin puts an item at the top of Discover, or takes it off; false when it isn't listed. */
	async pick(id: string, picked: boolean): Promise<boolean> {
		const row = this.row(id);
		if (!row || (picked && (row.listed === 0 || row.hidden === 1))) return false;
		this.sql.exec('UPDATE item SET picked = ? WHERE id = ?', picked ? Date.now() : 0, id);
		return true;
	}

	/** `name` is the account's username now, which its places take on. */
	async mine(account: string, name: string | null): Promise<WorkshopMine> {
		if (name !== null) await this.renamed(account, name);
		return mineOf(this.sql, account);
	}

	async renamed(account: string, name: string): Promise<void> {
		renamePerson(this.sql, { account, name });
		renameCredited(this.sql, { account, name });
	}

	async written(account: string): Promise<WorkshopWritten> {
		return writtenBy(this.sql, account);
	}

	async madeBy(accounts: string[]): Promise<BlockedWork> {
		return madeBy(this.sql, accounts);
	}

	async follows(account: string, creator: string): Promise<boolean> {
		return isFollowing(this.sql, account, creator);
	}

	async follow(account: string, creator: Named, on: boolean): Promise<boolean> {
		return setFollow(this.sql, account, creator, on);
	}

	async newFromFollowed(account: string, now: number): Promise<WorkshopItem[]> {
		return newFromFollowed(this.sql, account, now);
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
		return changePlace(this.sql, itemPlace(id), by, change, invitee, now);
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
		return changePlace(this.sql, teamPlace(by.account), by, change, invitee, now);
	}

	/**
	 * The accounts on an item's credits, asked ones too, for a publish by `account` to know who is
	 * new. None unless it works on the item, or its answers would tell a stranger who was asked.
	 */
	async credited(id: string, account: string): Promise<CreditedAccount[]> {
		const row = this.row(id);
		return row && this.role(row, account) ? creditedOn(this.sql, id, true) : [];
	}

	/** Accepts, declines or leaves an item or a team; false when the account wasn't asked. */
	async answer(account: string, answer: InvitationAnswer | CreditAnswer): Promise<boolean> {
		if ('credit' in answer) {
			const row = this.row(answer.credit);
			return row !== undefined && (await answerCredit(this.sql, row, account, answer));
		}
		return answerInvitation(this.sql, account, answer);
	}

	/** A deleted account: its items, team, favourites, counted achievements, follows, reviews and issues go, and it works on nothing. */
	async forget(account: string): Promise<void> {
		const own = this.sql
			.exec<{ id: string }>('SELECT id FROM item WHERE author = ?', account)
			.toArray();
		for (const { id } of own) await this.drop(id);
		forgetFavourites(this.sql, account);
		this.sql.exec('DELETE FROM review WHERE account = ?', account);
		forgetIssues(this.sql, account);
		forgetFollows(this.sql, account);
		stopCounting(this.sql, account);
		forgetPerson(this.sql, account);
		forgetCredited(this.sql, account);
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
		return putBackCopied(this.stores, this.copies, path, ids, accounts);
	}

	private async drop(id: string): Promise<void> {
		await dropItem(this.stores, id, this.row(id)?.author ?? '', Date.now());
		dropCounts(this.sql, id);
		dropIssues(this.sql, id);
		clearPlace(this.sql, itemPlace(id));
		clearCredited(this.sql, id);
	}
}
