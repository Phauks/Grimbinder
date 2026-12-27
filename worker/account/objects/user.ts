import { DurableObject } from 'cloudflare:workers';
import {
	MAX_DOC_BYTES,
	maxDocs,
	CONFIRMED_MS,
	MAX_SESSION_MS,
	SESSION_IDLE_MS,
	SHORT_SESSION_IDLE_MS,
	type AccountUser as User,
	type DevicePlace,
	type DeviceSession,
	type DocKind,
	type ProfileDoc,
	type SyncRequest,
	type SyncResponse,
	type SyncResult,
	isDocId
} from '../../../src/lib/core/protocol/account/account-protocol.ts';
import type {
	AccountKey,
	KeyRequest
} from '../../../src/lib/core/protocol/account/account-keys.ts';
import type { KeptGift } from '../../../src/lib/core/payments/gifts.ts';
import type { KeptSubscription } from '../../../src/lib/core/payments/subscriptions.ts';
import type { TrialYes } from '../../../src/lib/core/payments/trials.ts';
import { passwordHash, randomToken, sameHash, sha256 } from '../crypto.ts';
import {
	isFileHash,
	type FileRefusal
} from '../../../src/lib/core/protocol/account/account-files.ts';
import type { AccountEnv } from '../objects.ts';
import {
	putBackDocs,
	putBackProfile,
	readAccount,
	readDocs,
	saveAccount,
	type AccountSummary
} from '../../copies/account.ts';
import {
	changedDocs,
	docsOfKind,
	exportedDocs,
	readDoc,
	toDoc,
	withFeedback,
	writeDoc,
	type DocKey
} from './docs.ts';
import type { Closing } from '../../../src/lib/core/protocol/account/closing.ts';
import { SITE_URL } from '../../../src/lib/core/brand.ts';
import { CLOSING_TABLE, readClosing, writeClosing, type Standing } from './closing.ts';
import { AccountFiles } from './files.ts';
import { dropOldName, keepOldName, OLD_NAMES_TABLE, oldNames } from './old-names.ts';
import { checkKey, createKey, endAdminKeys, listKeys, updateKey, type KeyReach } from './keys.ts';
import {
	lookToClear,
	readLook,
	readLookPicture,
	type AccountLook,
	type LookPicture
} from './look.ts';
import { helperAsked, readHelperAsks, returnHelperAsk, takeHelperAsk } from './helper-asks.ts';
import { storedSessions, type AccountKept } from './kept.ts';
import * as gifts from './gifts.ts';
import { moderate, MODERATION_TABLES, type Moderation } from './moderation.ts';
import * as plan from './plan-people.ts';
import { readProfile } from './profile.ts';
import * as promo from './promo-gifts.ts';
import { readSessions, setPlace } from './sessions.ts';
import { HOUR_MS, type PasswordHash } from './shared.ts';
import * as subscriptions from './subscriptions.ts';
import { adultSince, USER_TABLES } from './user-tables.ts';
import * as votes from './votes.ts';
import * as step from './second-step.ts';
import { noteUse, noteWarned, readUse, USE_TABLE } from './use.ts';
import type { AccountUse } from '../../../src/lib/core/protocol/account/unused-accounts.ts';

/** `last_seen_at` is written at most this often, so reads don't each cost a write. */
const SEEN_GRANULARITY_MS = HOUR_MS;

export type PutResult =
	| { ok: true; doc: ProfileDoc }
	| { ok: false; reason: 'conflict'; doc: ProfileDoc }
	| { ok: false; reason: 'too-large' | 'too-many' };

/**
 * `remember` is false for a session made without "Remember me"; `confirmed` is true for a while
 * after someone proved on it that the account is theirs (CONFIRMED_MS).
 */
export type Authenticated = {
	user: User;
	sessionId: string;
	remember: boolean;
	confirmed: boolean;
	/** Whether this session passed the account's second step (second-step.ts). */
	secondStep: step.SecondStepState;
	/** Whether it did so in the last STEP_FRESH_MS. */
	stepFresh: boolean;
};

export class AccountUser extends DurableObject<AccountEnv> {
	private readonly sql: SqlStorage;
	private readonly files: AccountFiles;

	constructor(ctx: DurableObjectState, env: AccountEnv) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.files = new AccountFiles(this.sql, env.ACCOUNT_FILES, () => this.accountId());
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(
			[
				USER_TABLES,
				USE_TABLE,
				OLD_NAMES_TABLE,
				votes.VOTES_TABLE,
				MODERATION_TABLES,
				gifts.GIFT_TABLES,
				plan.PLAN_PEOPLE_TABLES,
				promo.PROMO_GIFT_TABLES,
				CLOSING_TABLE
			].join(';')
		);
		subscriptions.createSubscriptions(this.sql);
		this.files.createTable();
		this.sql.exec(step.SECOND_STEP_TABLES);
	}

	/** The account; nobody while an admin has it closed (closing.ts), as when it is deleted. */
	private user(): User | undefined {
		return readClosing(this.sql) ? undefined : this.stored();
	}

	/** The account, closed or not. */
	private stored(): User | undefined {
		return readProfile(this.sql, this.accountId(), this.privacy()?.version);
	}

	/** For admins, and for what drops the rows of deleted accounts: a closed one may come back. */
	async standing(): Promise<Standing> {
		const user = this.stored();
		const closing = readClosing(this.sql);
		if (!user) return { state: 'gone' };
		return closing ? { state: 'closed', user, closing } : { state: 'open', user };
	}

	/** An admin closes it: every device is signed out. Answers with how it was first closed. */
	async close(closing: Closing): Promise<Closing> {
		await this.endAllSessions();
		return writeClosing(this.sql, closing);
	}

	async reopen(now: number): Promise<void> {
		this.sql.exec('DELETE FROM closing');
		// The days it was closed aren't days nobody used it (use.ts).
		noteUse(this.sql, now);
	}

	/** After the new address was confirmed (`AccountEmail.confirmChange`). Returns the old one. */
	async setEmail(email: string): Promise<{ old: string | undefined; user: User | undefined }> {
		const old = this.user()?.email;
		this.sql.exec('UPDATE profile SET email = ? WHERE id = 1', email);
		return { old, user: this.user() };
	}

	/** Sets the profile icon (a character id), or clears it with null. */
	async setIcon(characterId: string | null): Promise<User | undefined> {
		if (characterId === null) this.sql.exec('DELETE FROM icon');
		else {
			this.sql.exec('INSERT OR REPLACE INTO icon (id, character_id) VALUES (1, ?)', characterId);
		}
		return this.user();
	}

	/** The person said they are 18 or over, where the first time stays, or took that back. */
	async setAdult(adult: boolean, now: number): Promise<User | undefined> {
		if (adult) this.sql.exec('INSERT OR IGNORE INTO adult (id, confirmed_at) VALUES (1, ?)', now);
		else this.sql.exec('DELETE FROM adult');
		return this.user();
	}

	/** An admin decided something about it, or it read what they did (moderation.ts). */
	async moderate(change: Moderation): Promise<User | undefined> {
		if (this.stored()) moderate(this.sql, change);
		return this.user();
	}

	/** After the name was claimed (`AccountName.claim`). Returns the old name. */
	async setUsername(name: string): Promise<{ old: string | null; user: User | undefined }> {
		const old = this.user()?.username ?? null;
		this.sql.exec('INSERT OR REPLACE INTO username (id, name) VALUES (1, ?)', name);
		dropOldName(this.sql, name);
		return { old, user: this.user() };
	}

	/** A name it changed from, kept for it (objects/old-names.ts). Returns any to free instead. */
	async keepOldName(name: string, now: number): Promise<string[]> {
		return keepOldName(this.sql, name, now);
	}

	/** An admin took the name away (plan S27). Returns the old name, to release. */
	async clearUsername(): Promise<{ old: string | null; user: User | undefined }> {
		const old = this.user()?.username ?? null;
		this.sql.exec('DELETE FROM username');
		return { old, user: this.user() };
	}

	/** Sets or replaces the password from its hash (`hashPassword`). */
	async setPasswordHash(password: PasswordHash, now: number): Promise<User | undefined> {
		this.sql.exec(
			'INSERT OR REPLACE INTO password (id, hash, salt, iterations, updated_at) VALUES (1, ?, ?, ?, ?)',
			password.hash,
			password.salt,
			password.iterations,
			now
		);
		return this.user();
	}

	/** Whether the account has a password, so sign-in offers it. */
	async hasPassword(): Promise<boolean> {
		return this.sql.exec('SELECT 1 FROM password WHERE id = 1').toArray().length > 0;
	}

	/** Whether `password` is this account's. False when it has none. */
	async checkPassword(password: string): Promise<boolean> {
		const row = this.sql
			.exec<{ hash: string; salt: string; iterations: number }>(
				'SELECT hash, salt, iterations FROM password WHERE id = 1'
			)
			.toArray()[0];
		if (!row) return false;
		return sameHash(await passwordHash(password, row.salt, row.iterations), row.hash);
	}

	/** The admins' list of every account, where this Worker binds it (objects/directory.ts). */
	private directory() {
		const directory = this.env.ACCOUNT_DIRECTORY;
		return directory?.get(directory.idFromName('all'));
	}

	/**
	 * Adds this account to the admins' list once: new accounts as they are made, older ones the
	 * next time they are used.
	 */
	private async addToDirectory(): Promise<void> {
		const directory = this.directory();
		if (!directory || this.sql.exec('SELECT 1 FROM listed').toArray().length) return;
		await directory.add(this.accountId());
		this.sql.exec('INSERT OR IGNORE INTO listed (id) VALUES (1)');
	}

	private accountId(): string {
		return (
			this.sql
				.exec<{ account_id: string }>('SELECT account_id FROM account WHERE id = 1')
				.toArray()[0]?.account_id ?? this.ctx.id.toString()
		);
	}

	/**
	 * Makes the account, with the privacy policy version accepted to make it. False when this
	 * id already belongs to one (the caller picks another).
	 */
	async init(accountId: string, email: string, now: number, privacy: string): Promise<boolean> {
		if (this.stored()) return false;
		this.sql.exec('INSERT INTO account (id, account_id) VALUES (1, ?)', accountId);
		this.sql.exec('INSERT INTO profile (id, email, created_at) VALUES (1, ?, ?)', email, now);
		await this.acceptPrivacy(privacy, now);
		await this.addToDirectory();
		return true;
	}

	/** The privacy policy version this user last accepted; undefined for older accounts. */
	async privacyVersion(): Promise<string | undefined> {
		return this.privacy()?.version;
	}

	async acceptPrivacy(version: string, now: number): Promise<User | undefined> {
		this.sql.exec(
			`INSERT INTO privacy (id, version, accepted_at) VALUES (1, ?, ?)
			 ON CONFLICT (id) DO UPDATE SET version = excluded.version, accepted_at = excluded.accepted_at`,
			version,
			now
		);
		return this.user();
	}

	private privacy(): { version: string; acceptedAt: number } | undefined {
		const row = this.sql
			.exec<{ version: string; accepted_at: number }>(
				'SELECT version, accepted_at FROM privacy WHERE id = 1'
			)
			.toArray()[0];
		return row && { version: row.version, acceptedAt: row.accepted_at };
	}

	/**
	 * Starts a session; the cookie value is `<user id>.<secret>`. Without `remember` it ends
	 * after SHORT_SESSION_IDLE_MS unused (and its cookie when the browser closes).
	 */
	async createSession(
		device: string,
		now: number,
		remember = true,
		place?: DevicePlace
	): Promise<string> {
		const secret = randomToken();
		const id = randomToken(9);
		noteUse(this.sql, now);
		this.sql.exec(
			'INSERT INTO sessions (id, token_hash, device, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
			id,
			await sha256(`session:${secret}`),
			device.slice(0, 60),
			now,
			now
		);
		if (!remember) this.sql.exec('INSERT INTO short_session (id) VALUES (?)', id);
		await this.confirmSession(id, now);
		if (place) setPlace(this.sql, id, place);
		return `${this.accountId()}.${secret}`;
	}

	/** The profile, or undefined once the account is closed or deleted. */
	async profile(): Promise<User | undefined> {
		return this.user();
	}

	/** Its Profile look and who may see it (Trevor, 2026-12-22; worker/friends/looks.ts). */
	async look(): Promise<AccountLook> {
		return readLook(this.sql, this.user());
	}

	async lookPicture(rev: number): Promise<LookPicture | undefined> {
		return this.user() && readLookPicture(this.sql, this.files, rev);
	}

	/** Whether its Profile holds a picture or words, for the admins' list. */
	async hasLook(): Promise<boolean> {
		return lookToClear(this.sql).length > 0;
	}

	/** An admin took its picture and words away; its devices hear of it as of any other change. */
	async clearLook(now: number): Promise<void> {
		for (const { kind, id, rev, body } of lookToClear(this.sql))
			await this.putDoc(kind, id, rev, body, body === undefined, now);
	}

	/** When any of this account's devices was last seen, to the hour (friends' presence, plan F5). */
	async lastSeen(): Promise<number | undefined> {
		const row = this.sql
			.exec<{ at: number | null }>('SELECT MAX(last_seen_at) AS at FROM sessions')
			.one();
		return row.at ?? undefined;
	}

	/** The nightly job (worker/time-limits.ts): old ratings go, and it hears of the last use. */
	async use(now: number): Promise<AccountUse> {
		votes.dropOldVotes(this.sql, now);
		gifts.changeGift(this.sql, { over: now }, () => {});
		plan.dropOldPlaces(this.sql, now);
		return readUse(this.sql, now);
	}

	/** The email about its deletion went out. */
	async warned(now: number): Promise<void> {
		noteWarned(this.sql, now);
	}

	/**
	 * The signed-in user for a session secret, or undefined when it isn't (or no longer) valid.
	 * `inUse` is false to look at a session without counting it as used.
	 */
	async authenticate(
		secret: string,
		now: number,
		place?: DevicePlace,
		inUse = true
	): Promise<Authenticated | undefined> {
		const user = this.user();
		if (!user) return undefined;
		this.sql.exec(
			'DELETE FROM sessions WHERE last_seen_at < ? OR created_at < ?',
			now - SESSION_IDLE_MS,
			now - MAX_SESSION_MS
		);
		this.sql.exec(
			'DELETE FROM sessions WHERE last_seen_at < ? AND id IN (SELECT id FROM short_session)',
			now - SHORT_SESSION_IDLE_MS
		);
		this.sql.exec('DELETE FROM short_session WHERE id NOT IN (SELECT id FROM sessions)');
		this.sql.exec('DELETE FROM session_place WHERE id NOT IN (SELECT id FROM sessions)');
		this.sql.exec('DELETE FROM session_confirmed WHERE id NOT IN (SELECT id FROM sessions)');
		step.dropEndedSteps(this.sql);
		const hash = await sha256(`session:${secret}`);
		const row = this.sql
			.exec<{ id: string; last_seen_at: number }>(
				'SELECT id, last_seen_at FROM sessions WHERE token_hash = ?',
				hash
			)
			.toArray()[0];
		if (!row) return undefined;
		if (inUse && now - row.last_seen_at > SEEN_GRANULARITY_MS) {
			this.sql.exec('UPDATE sessions SET last_seen_at = ? WHERE id = ?', now, row.id);
			noteUse(this.sql, now);
			if (place) setPlace(this.sql, row.id, place);
		}
		const short = this.sql
			.exec<{ n: number }>('SELECT COUNT(*) AS n FROM short_session WHERE id = ?', row.id)
			.one().n;
		const confirmed = this.sql
			.exec('SELECT 1 FROM session_confirmed WHERE id = ? AND at > ?', row.id, now - CONFIRMED_MS)
			.toArray().length;
		await this.addToDirectory();
		return {
			user,
			sessionId: row.id,
			remember: short === 0,
			confirmed: confirmed > 0,
			secondStep: step.secondStepOf(this.sql, row.id),
			stepFresh: step.stepIsFresh(this.sql, row.id, now)
		};
	}

	/** Someone proved on this session that the account is theirs. */
	async confirmSession(id: string, now: number): Promise<void> {
		this.sql.exec('INSERT OR REPLACE INTO session_confirmed (id, at) VALUES (?, ?)', id, now);
	}

	/** The key to put in an authenticator app; nothing changes until a code from it is typed. */
	async startSecondStep(now: number): Promise<string> {
		return step.startSecondStep(this.sql, now);
	}

	/** The backup codes, returned only now; undefined for a wrong code. */
	async finishSecondStep(code: string, session: string, now: number) {
		const codes = await step.finishSecondStep(this.sql, code, session, now);
		if (codes) endAdminKeys(this.sql);
		return codes;
	}

	/** Without `keep`, the code counts for one act alone. */
	async enterSecondStep(
		code: string,
		session: string,
		now: number,
		keep = true
	): Promise<step.SecondStepResult> {
		return step.enterSecondStep(this.sql, code, session, now, keep);
	}

	async hasSecondStep(): Promise<boolean> {
		return step.hasSecondStep(this.sql);
	}

	/** They set it up again before their role does anything, and sign in again first. */
	async clearSecondStep(): Promise<void> {
		step.clearSecondStep(this.sql);
		await this.endAllSessions();
	}

	async endAdminKeys(): Promise<void> {
		endAdminKeys(this.sql);
	}

	/** The sign-ins that still count, so a device signed out of is told nothing more. */
	async liveSessions(now: number): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>(
				`SELECT id FROM sessions WHERE last_seen_at >= ? AND created_at >= ?
				AND (last_seen_at >= ? OR id NOT IN (SELECT id FROM short_session))`,
				now - SESSION_IDLE_MS,
				now - MAX_SESSION_MS,
				now - SHORT_SESSION_IDLE_MS
			)
			.toArray()
			.map(({ id }) => id);
	}

	async sessions(currentId: string): Promise<DeviceSession[]> {
		return readSessions(this.sql, currentId);
	}

	/** Makes a key; its text is returned only now. Undefined when the account has MAX_KEYS. */
	async createKey(
		asked: KeyRequest,
		now: number
	): Promise<{ key: string; info: AccountKey } | undefined> {
		return this.user() && createKey(this.sql, this.accountId(), asked, now);
	}

	/** Changes everything about a key but its text. Undefined when there is no such key. */
	async updateKey(id: string, asked: KeyRequest, now: number): Promise<AccountKey | undefined> {
		return updateKey(this.sql, id, asked, now);
	}

	/** One key's settings, for the key itself to read (`KEY_SELF_API`). */
	async keyInfo(id: string, now: number): Promise<AccountKey | undefined> {
		return (await this.listKeys(now)).find((key) => key.id === id);
	}

	async listKeys(now: number): Promise<AccountKey[]> {
		return listKeys(this.sql, now);
	}

	/** Whether there was such a key. It stops working at once. */
	async revokeKey(id: string): Promise<boolean> {
		return this.sql.exec('DELETE FROM api_keys WHERE id = ?', id).rowsWritten > 0;
	}

	/** The account and what the key may reach, or undefined when it isn't valid (keys.ts). */
	async checkKey(
		keyId: string,
		secret: string,
		now: number,
		address: string | null
	): Promise<({ user: User } & KeyReach) | undefined> {
		const user = this.user();
		const reach = user && (await checkKey(this.sql, keyId, secret, now, address));
		return reach && { user, ...reach };
	}

	async endSession(id: string): Promise<void> {
		this.sql.exec('DELETE FROM sessions WHERE id = ?', id);
	}

	async endOtherSessions(keepId: string): Promise<void> {
		this.sql.exec('DELETE FROM sessions WHERE id != ?', keepId);
		endAdminKeys(this.sql);
	}

	async endAllSessions(): Promise<void> {
		this.sql.exec('DELETE FROM sessions');
		endAdminKeys(this.sql);
	}

	async listDocs(kind: DocKind): Promise<ProfileDoc[]> {
		return docsOfKind(this.sql, kind);
	}

	/**
	 * Saves a document if `baseRev` is the stored revision (0 for a new one), else returns the
	 * stored copy so the device can resolve the conflict (07 §3). Deleting keeps a tombstone
	 * so other devices learn about it.
	 */
	async putDoc(
		kind: DocKind,
		id: string,
		baseRev: number,
		body: unknown,
		deleted: boolean,
		now: number
	): Promise<PutResult> {
		const text = deleted ? null : JSON.stringify(body ?? null);
		if (text && text.length > MAX_DOC_BYTES) return { ok: false, reason: 'too-large' };
		const existing = readDoc(this.sql, kind, id);
		const storedRev = existing?.rev ?? 0;
		if (baseRev !== storedRev) {
			if (existing) return { ok: false, reason: 'conflict', doc: toDoc(existing) };
			return {
				ok: false,
				reason: 'conflict',
				doc: { id, kind, rev: 0, updatedAt: 0, deleted: true }
			};
		}
		if (!existing) {
			const count = this.sql
				.exec<{ n: number }>('SELECT COUNT(*) AS n FROM doc WHERE kind = ? AND deleted = 0', kind)
				.one().n;
			if (count >= maxDocs(kind)) return { ok: false, reason: 'too-many' };
		}
		const rev = storedRev + 1;
		writeDoc(this.sql, { kind, id, rev, updated_at: now, deleted: deleted ? 1 : 0, body: text });
		if (kind === 'media' && existing?.body) {
			const { file } = JSON.parse(existing.body) as { file?: unknown };
			// A file it can't delete now is left for a later upload to clear.
			if (isFileHash(file)) await this.files.dropIfUnnamed(file, now).catch(() => {});
		}
		return {
			ok: true,
			doc: {
				id,
				kind,
				rev,
				updatedAt: now,
				deleted,
				...(text === null ? {} : { body: JSON.parse(text) as unknown })
			}
		};
	}

	/**
	 * Applies a device's queued changes in order (each as `putDoc`), then returns the
	 * documents of `kinds` changed after `since`, oldest first, up to about MAX_SYNC_BYTES.
	 */
	async sync(request: SyncRequest, now: number): Promise<SyncResponse> {
		const results: SyncResult[] = [];
		for (const change of request.changes) {
			const { kind, id } = change;
			const result = await this.putDoc(
				kind,
				id,
				change.baseRev,
				change.body,
				change.deleted === true,
				now
			);
			results.push(
				result.ok
					? { kind, id, status: 'saved', doc: result.doc }
					: result.reason === 'conflict'
						? { kind, id, status: 'conflict', doc: result.doc }
						: { kind, id, status: result.reason }
			);
		}
		return { results, ...changedDocs(this.sql, request) };
	}

	/** Keeps one of the account's pictures or sounds; why not, when it can't. */
	async putFile(
		hash: string,
		data: ArrayBuffer,
		now: number,
		room: number
	): Promise<FileRefusal | undefined> {
		return this.files.put(hash, data, now, room);
	}

	async getFile(hash: string): Promise<ArrayBuffer | undefined> {
		return this.files.get(hash);
	}

	/** Keeps a Tabletop Simulator table's picture, served to anyone with its link. */
	async putTablePicture(hash: string, data: ArrayBuffer, room: number) {
		return this.files.putTablePicture(hash, data, room);
	}

	async clearTablePictures(): Promise<void> {
		await this.files.clearTablePictures();
	}

	/** The bytes of every picture and sound kept. */
	async fileBytes(): Promise<number> {
		return this.files.used();
	}

	/** The names of every picture and sound kept, for "Download my data". */
	async listFiles(): Promise<string[]> {
		return this.files.list();
	}

	/**
	 * What is stored for this user, for "Download my data", but for the documents and files, which
	 * may be too many to send at once (`exportDocs`, `getFile`).
	 */
	async exportAll(): Promise<AccountKept> {
		return {
			user: this.user(),
			privacy: this.privacy(),
			sessions: storedSessions(await this.sessions('')),
			subscriptions: await this.subscriptions(),
			trialAgreed: subscriptions.readTrialYes(this.sql),
			gifts: { given: gifts.giftsGiven(this.sql), received: gifts.giftsReceived(this.sql) },
			fromCodes: promo.promoGiftsKept(this.sql),
			planPeople: plan.planPeople(this.sql).people,
			onPlans: plan.onPlans(this.sql),
			adultConfirmedAt: adultSince(this.sql),
			apiKeys: await this.listKeys(Date.now()),
			oldUsernames: oldNames(this.sql, Date.now()),
			tablePictures: this.files.tablePictures().map((path) => `${SITE_URL}${path}`),
			helperAsks: readHelperAsks(this.sql),
			storytellerRatings: votes.exportedVotes(this.sql, Date.now())
		};
	}

	/** The account's paid subscriptions (core/payments/subscriptions.ts `SubscriptionStore`). */
	async subscriptions(): Promise<KeptSubscription[]> {
		return subscriptions.readSubscriptions(this.sql);
	}

	async keepSubscription(subscription: KeptSubscription, askedAt: number): Promise<boolean> {
		if (!this.stored()) return false;
		subscriptions.writeSubscription(this.sql, subscription, askedAt);
		return true;
	}

	async trialAgreed(yes: TrialYes): Promise<void> {
		if (this.user()) subscriptions.keepTrialYes(this.sql, yes);
	}

	/** Pro a friend bought it, or it bought a friend (gifts.ts); false when it doesn't exist. */
	async gift(change: gifts.GiftChange): Promise<boolean> {
		// A closed account gets no gift, but still hears of one that ends or whose giver is gone.
		if (!('receive' in change ? this.user() : this.stored())) return false;
		gifts.changeGift(this.sql, change, (tell) => moderate(this.sql, { tell }));
		return true;
	}

	/** Pro or space from a code (promo-gifts.ts); true when Pro started. */
	async promo(gift: promo.PromoGift): Promise<boolean> {
		return !!this.user() && promo.givePromo(this.sql, gift, (tell) => moderate(this.sql, { tell }));
	}

	async promoState(use?: string): Promise<promo.PromoState> {
		return promo.promoStateOf(this.sql, this.user(), use);
	}

	async giftOrders(): Promise<string[]> {
		return gifts.giftOrders(this.sql);
	}

	async giftTo(id: string, order: string): Promise<string | undefined> {
		return gifts.giftTo(this.sql, id, order);
	}

	async giftsGiven(): Promise<KeptGift[]> {
		return gifts.giftsGiven(this.sql);
	}

	/** Who shares the plan it pays for, and whose it is on, after `change` (plan-people.ts). */
	async planPeople(change?: plan.PeopleChange): Promise<plan.PlanPeople> {
		return plan.planPeople(this.sql, this.stored() && change);
	}

	/** How many times the account asked the Helper in `month` (core/helper/helper.ts). */
	async helperAsked(month: string): Promise<number> {
		return helperAsked(this.sql, month);
	}

	/** Counts one ask of the Helper before it is made; false once `most` are used up. */
	async takeHelperAsk(month: string, most: number): Promise<boolean> {
		return !!this.user() && takeHelperAsk(this.sql, month, most);
	}

	async returnHelperAsk(month: string): Promise<void> {
		returnHelperAsk(this.sql, month);
	}

	/** The documents after `after`, for "Download my data" (`exportedDocs`). */
	async exportDocs(after?: DocKey): Promise<{ json: string; last: DocKey } | undefined> {
		return exportedDocs(this.sql, after);
	}

	/**
	 * Players' feedback on a game this account told (Trevor, 2026-11-16: "Server should save
	 * because it can tie to an account or accounts"). The room adds what arrived to the account's
	 * copy, one document per game, which every signed-in device then syncs. Nothing is kept for
	 * an account that doesn't exist.
	 */
	async addFeedback(gameId: string, incoming: unknown[], now: number): Promise<void> {
		if (!isDocId(gameId) || !Array.isArray(incoming) || !this.user()) return;
		const next = withFeedback(this.sql, gameId, incoming);
		if (next) await this.putDoc('feedback', gameId, next.rev, next.body, false, now);
	}

	/** What a game's players gave this account as its Storyteller (worker/storyteller-ratings.ts). */
	async addVotes(gameId: string, given: unknown[], now: number): Promise<void> {
		if (isDocId(gameId) && this.user()) votes.keepVotes(this.sql, gameId, given, now);
	}

	async storytellerRating(now: number) {
		return votes.publicRating(this.sql, this.user()?.adult === true, now);
	}

	async ratingProgress(now: number) {
		return votes.ratingSoFar(this.sql, now);
	}

	/** Writes this account's part of a nightly copy (worker/copies/); undefined once deleted. */
	async saveCopy(folder: string): Promise<AccountSummary | undefined> {
		const user = this.user();
		return user && saveAccount(this.env.COPIES!, folder, this.sql, user, this.privacy());
	}

	/** Puts back documents from a copy, and the account itself if it is gone; how many documents. */
	async putBack(folder: string, replace: boolean): Promise<number | undefined> {
		const copies = this.env.COPIES!;
		const copy = await readAccount(copies, folder);
		if (!copy) return undefined;
		if (!this.stored()) putBackProfile(this.sql, copy);
		await this.directory()?.add(this.accountId());
		this.sql.exec('INSERT OR IGNORE INTO listed (id) VALUES (1)');
		let count = 0;
		// Broken off halfway, it is safe to run again: what is back already is left alone.
		for (let part = 0; part < copy.parts; part++) {
			const docs = await readDocs(copies, folder, part);
			count += putBackDocs(this.sql, copy, docs, replace, Date.now());
		}
		return count;
	}

	/** Deletes the user and everything stored for them. Returns the email and name to release. */
	async deleteAccount(): Promise<{ email?: string; usernames: string[] }> {
		// First, while the account is still there to try again.
		await this.files.clear();
		const user = this.stored();
		const old = oldNames(this.sql, Date.now()).map(({ name }) => name);
		if (user) await this.directory()?.remove(user.id);
		await this.ctx.storage.deleteAll();
		this.createTables();
		return { email: user?.email, usernames: [...(user?.username ? [user.username] : []), ...old] };
	}
}
