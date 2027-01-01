import { DurableObject } from 'cloudflare:workers';
import {
	acceptsJoinRules,
	parseJoinRules,
	type JoinRules
} from '../../src/lib/core/join-rules/join-rules.ts';
import {
	GROUP_GAME_TTL_MS,
	MAX_GROUP_MEMBERS,
	MAX_GROUP_REQUESTS
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { GroupLicenses, HeldLicenses } from '../../src/lib/core/payments/given-plan.ts';
import type { PollDraft } from '../../src/lib/core/polls/polls.ts';
import type { Closing } from '../../src/lib/core/protocol/account/closing.ts';
import { CLOSING_TABLE, readClosing, writeClosing } from '../account/objects/closing.ts';
import { GroupPolls, type PostedPoll } from './polls.ts';

/** What a group holds about itself. */
export interface GroupInfo {
	name: string;
	owner: string;
	members: number;
	/** Requests to join waiting for the owner. */
	requests: number;
}

/** Someone asking to join, and when they asked. */
export interface GroupRequest {
	id: string;
	at: number;
}

/** A live room a Storyteller shows in the group. */
export interface GroupRoom {
	room: string;
	storyteller: string;
	title: string;
	at: number;
	/** Until when it asks for more players (plan M242); 0 when it doesn't. */
	needUntil: number;
}

/**
 * One group (plan F6), named by its join code: its name, who started it, its members, the
 * requests to join its owner hasn't answered (plan M119), the members it notifies of new games
 * and the live rooms Storytellers show in it. Each member's FriendBook lists the group's code
 * too, and each asker's its request; the route (worker/friends/groups.ts) writes both, and
 * every method is safe to run twice.
 */
export class FriendGroup extends DurableObject {
	private readonly sql: SqlStorage;
	private readonly groupPolls: GroupPolls;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.groupPolls = new GroupPolls(this.sql);
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS info (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				name TEXT NOT NULL,
				owner TEXT NOT NULL,
				created_at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS member (id TEXT PRIMARY KEY, joined_at INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS request (id TEXT PRIMARY KEY, asked_at INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS notify (id TEXT PRIMARY KEY);
			CREATE TABLE IF NOT EXISTS rules (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				text TEXT NOT NULL,
				template TEXT,
				at INTEGER NOT NULL
			);
			-- Free Pro licenses an admin gave the group, and the members who hold one.
			CREATE TABLE IF NOT EXISTS license (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				count INTEGER NOT NULL,
				until INTEGER,
				reason TEXT NOT NULL,
				at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS licensed (id TEXT PRIMARY KEY);
			CREATE TABLE IF NOT EXISTS room (
				room TEXT PRIMARY KEY,
				storyteller TEXT NOT NULL,
				title TEXT NOT NULL,
				at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS need (room TEXT PRIMARY KEY, until INTEGER NOT NULL);
		`);
		this.sql.exec(CLOSING_TABLE);
		this.groupPolls.createTables();
	}

	/** Starts the group with its owner as its first member; false when the code is taken. */
	async create(owner: string, name: string, now: number): Promise<boolean> {
		if (this.sql.exec('SELECT 1 FROM info').toArray().length) return false;
		this.sql.exec(
			'INSERT INTO info (id, name, owner, created_at) VALUES (1, ?, ?, ?)',
			name,
			owner,
			now
		);
		this.sql.exec('INSERT OR IGNORE INTO member (id, joined_at) VALUES (?, ?)', owner, now);
		return true;
	}

	/** The group, or undefined when there is none by this code, or an admin has it closed. */
	async info(): Promise<GroupInfo | undefined> {
		return readClosing(this.sql) ? undefined : this.stored();
	}

	/** For admins, and for what drops deleted groups: a closed one too, which may come back. */
	async standing(): Promise<{ info: GroupInfo; closing?: Closing } | undefined> {
		const info = this.stored();
		const closing = readClosing(this.sql);
		return info && { info, ...(closing && { closing }) };
	}

	/** An admin closes it: to its members it is gone. Answers with how it was first closed. */
	async close(closing: Closing): Promise<Closing> {
		return writeClosing(this.sql, closing);
	}

	async reopen(): Promise<void> {
		this.sql.exec('DELETE FROM closing');
	}

	private stored(): GroupInfo | undefined {
		const row = this.sql
			.exec<{ name: string; owner: string }>('SELECT name, owner FROM info')
			.toArray()[0];
		if (!row) return undefined;
		const members = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM member').one().n;
		const requests = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM request').one().n;
		return { name: row.name, owner: row.owner, members, requests };
	}

	/** Gives the group another name, already checked (`normaliseGroupName`); false with no group. */
	async rename(name: string): Promise<boolean> {
		return this.sql.exec('UPDATE info SET name = ? WHERE id = 1', name).rowsWritten > 0;
	}

	async isMember(id: string): Promise<boolean> {
		if (readClosing(this.sql)) return false;
		return this.sql.exec('SELECT 1 FROM member WHERE id = ?', id).toArray().length > 0;
	}

	async hasAsked(id: string): Promise<boolean> {
		return this.sql.exec('SELECT 1 FROM request WHERE id = ?', id).toArray().length > 0;
	}

	/** The rules people accept to join (core/join-rules); undefined when the owner set none. */
	async rules(): Promise<JoinRules | undefined> {
		const row = this.sql
			.exec<{ text: string; template: string | null; at: number }>(
				'SELECT text, template, at FROM rules'
			)
			.toArray()[0];
		return row ? parseJoinRules({ ...row, template: row.template ?? undefined }) : undefined;
	}

	/** The owner's rules, already checked and stamped (`stampJoinRules`), or none. */
	async setRules(rules: JoinRules | undefined): Promise<void> {
		this.sql.exec('DELETE FROM rules');
		if (!rules) return;
		this.sql.exec(
			'INSERT INTO rules (id, text, template, at) VALUES (1, ?, ?, ?)',
			rules.text,
			rules.template ?? null,
			rules.at
		);
	}

	/**
	 * Asks to join (plan M119): the owner answers. 'member' when already in, 'missing' with no
	 * group by this code, 'full' at the member limit or with too many requests waiting, 'rules'
	 * when `accepted` isn't the time of the group's rules now (a newcomer must read them).
	 */
	async ask(
		id: string,
		now: number,
		accepted?: unknown
	): Promise<'asked' | 'member' | 'missing' | 'full' | 'rules'> {
		const info = await this.info();
		if (!info) return 'missing';
		if (await this.isMember(id)) return 'member';
		if (!acceptsJoinRules(await this.rules(), accepted)) return 'rules';
		if (await this.hasAsked(id)) return 'asked';
		if (info.members >= MAX_GROUP_MEMBERS || info.requests >= MAX_GROUP_REQUESTS) return 'full';
		this.sql.exec('INSERT INTO request (id, asked_at) VALUES (?, ?)', id, now);
		return 'asked';
	}

	/** The requests waiting, oldest first. */
	async requests(): Promise<GroupRequest[]> {
		return this.sql
			.exec<{ id: string; at: number }>(
				'SELECT id, asked_at AS at FROM request ORDER BY asked_at, id'
			)
			.toArray()
			.map(({ id, at }) => ({ id, at }));
	}

	/**
	 * The owner answers a request: approved, the asker becomes a member ('full' at the limit,
	 * when the request waits on). Declined or cancelled, it goes. False with no such request.
	 */
	async answer(id: string, approve: boolean, now: number): Promise<boolean | 'full'> {
		if (!(await this.hasAsked(id))) return false;
		if (approve) {
			const info = await this.info();
			if (!info || info.members >= MAX_GROUP_MEMBERS) return 'full';
			this.sql.exec('INSERT OR IGNORE INTO member (id, joined_at) VALUES (?, ?)', id, now);
		}
		this.sql.exec('DELETE FROM request WHERE id = ?', id);
		return true;
	}

	/**
	 * Makes another member the owner (Trevor, 2026-12-22: "new group owners"): `to`, or else the
	 * one in it longest. False when `from` isn't the owner, or there is nobody to take over.
	 */
	async handOver(from: string, to?: string): Promise<boolean> {
		const next = (await this.members()).find((id) => id !== from && (!to || id === to));
		if (!next || this.stored()?.owner !== from) return false;
		this.sql.exec('UPDATE info SET owner = ? WHERE id = 1', next);
		return true;
	}

	/**
	 * Takes a member out, with any room they showed, their polls and what they picked. The owner
	 * hands it over first.
	 */
	async leave(id: string): Promise<void> {
		this.sql.exec('DELETE FROM member WHERE id = ? AND id != (SELECT owner FROM info)', id);
		for (const table of ['notify', 'licensed'])
			this.sql.exec(`DELETE FROM ${table} WHERE id NOT IN (SELECT id FROM member)`);
		this.sql.exec('DELETE FROM room WHERE storyteller = ?', id);
		this.groupPolls.forget(id);
	}

	/** The group's polls as `me` sees them; undefined when they aren't a member. */
	async polls(me: string): Promise<PostedPoll[] | undefined> {
		return (await this.isMember(me)) ? this.groupPolls.list(me, Date.now()) : undefined;
	}

	/** Posts a poll, already checked (`parsePollDraft`): 'full' with too many open. */
	async postPoll(me: string, draft: PollDraft): Promise<boolean | 'full'> {
		if (!(await this.isMember(me))) return false;
		if (!this.groupPolls.post(me, draft, Date.now())) return 'full';
		await this.sweepPolls();
		return true;
	}

	/** False when `me` isn't a member, the poll ended or it has no such answer. */
	async pickAnswer(me: string, poll: number, answer: number, on: boolean): Promise<boolean> {
		return (await this.isMember(me)) && this.groupPolls.pick(me, poll, answer, on, Date.now());
	}

	/** Who posted a poll, or the group's owner, ends it or deletes it. */
	async changePoll(me: string, poll: number, change: 'end' | 'delete'): Promise<boolean> {
		if (!(await this.isMember(me))) return false;
		const owner = (await this.info())?.owner === me;
		const done =
			change === 'end'
				? this.groupPolls.end(me, poll, owner, Date.now())
				: this.groupPolls.delete(me, poll, owner);
		if (done) await this.sweepPolls();
		return done;
	}

	/** A poll's words as a member sees them, for a report of it (worker/reports.ts). */
	async pollWords(me: string, poll: number): Promise<string | undefined> {
		return (await this.isMember(me)) ? this.groupPolls.words(poll) : undefined;
	}

	/** Who posted a poll, for a report of it (worker/report-about.ts). */
	async pollAuthor(poll: number): Promise<string | undefined> {
		return this.groupPolls.author(poll);
	}

	/** An admin takes down one reported poll. */
	async takeDownPoll(poll: number): Promise<void> {
		this.groupPolls.delete('', poll, true);
		await this.sweepPolls();
	}

	/** Polls are the only thing here deleted by the clock (POLL_KEPT_MS). */
	private async sweepPolls(): Promise<void> {
		const next = this.groupPolls.sweep(Date.now());
		if (next !== undefined) await this.ctx.storage.setAlarm(next);
	}

	override async alarm(): Promise<void> {
		await this.sweepPolls();
	}

	/** Turns a member's notifications of new games on or off; false when they aren't a member. */
	async setNotify(id: string, on: boolean): Promise<boolean> {
		if (!(await this.isMember(id))) return false;
		if (on) this.sql.exec('INSERT OR IGNORE INTO notify (id) VALUES (?)', id);
		else this.sql.exec('DELETE FROM notify WHERE id = ?', id);
		return true;
	}

	async notifies(id: string): Promise<boolean> {
		return this.sql.exec('SELECT 1 FROM notify WHERE id = ?', id).toArray().length > 0;
	}

	/** The members told of a new game, leaving out the Storyteller who started it. */
	async notified(except: string): Promise<string[]> {
		if (readClosing(this.sql)) return [];
		return this.sql
			.exec<{ id: string }>(
				'SELECT notify.id AS id FROM notify JOIN member ON member.id = notify.id WHERE notify.id != ?',
				except
			)
			.toArray()
			.map((row) => row.id);
	}

	/** The group's Pro licenses and who holds one; undefined with none. Ended, both are forgotten. */
	async licenses(now: number): Promise<HeldLicenses | undefined> {
		this.sql.exec('DELETE FROM license WHERE until <= ?', now);
		const given = this.sql
			.exec<GroupLicenses & Record<string, SqlStorageValue>>(
				'SELECT count, until, reason, at FROM license'
			)
			.toArray()[0];
		if (!given) {
			this.sql.exec('DELETE FROM licensed');
			return undefined;
		}
		const holders = this.sql.exec<{ id: string }>('SELECT id FROM licensed ORDER BY rowid');
		return { ...given, holders: holders.toArray().map(({ id }) => id) };
	}

	/**
	 * Gives the group licenses, changes them, or takes them all back: answers with who holds one
	 * now, or undefined when more are held than `next` has.
	 */
	async setLicenses(next: GroupLicenses | undefined): Promise<string[] | undefined> {
		const holders = (await this.licenses(Date.now()))?.holders ?? [];
		if (next && holders.length > next.count) return undefined;
		this.sql.exec('DELETE FROM license');
		if (!next) {
			this.sql.exec('DELETE FROM licensed');
			return [];
		}
		const { count, until, reason, at } = next;
		this.sql.exec(
			'INSERT INTO license (id, count, until, reason, at) VALUES (1, ?, ?, ?, ?)',
			count,
			until,
			reason,
			at
		);
		return holders;
	}

	/** Gives a member a license, or frees theirs: 'full' with none left, false for no member. */
	async holdLicense(id: string, on: boolean): Promise<boolean | 'full'> {
		if (!on) {
			this.sql.exec('DELETE FROM licensed WHERE id = ?', id);
			return true;
		}
		const given = await this.licenses(Date.now());
		if (!given || !(await this.isMember(id))) return false;
		if (given.holders.includes(id)) return true;
		if (given.holders.length >= given.count) return 'full';
		this.sql.exec('INSERT INTO licensed (id) VALUES (?)', id);
		return true;
	}

	/** Members' ids, the owner first, then oldest first. */
	async members(): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>(
				'SELECT id FROM member ORDER BY id = (SELECT owner FROM info) DESC, joined_at, id'
			)
			.toArray()
			.map((row) => row.id);
	}

	/**
	 * Shows or hides a member's live room in the group: 'new' when it wasn't showing, so its
	 * members are told; false when the Storyteller isn't a member.
	 */
	async showRoom(
		storyteller: string,
		room: string,
		show: boolean,
		title: string,
		now: number
	): Promise<boolean | 'new'> {
		if (!(await this.isMember(storyteller))) return false;
		if (!show) {
			this.sql.exec('DELETE FROM room WHERE room = ? AND storyteller = ?', room, storyteller);
			return true;
		}
		const shown = this.sql
			.exec('SELECT 1 FROM room WHERE room = ? AND at >= ?', room, now - GROUP_GAME_TTL_MS)
			.toArray().length;
		this.sql.exec(
			'INSERT OR REPLACE INTO room (room, storyteller, title, at) VALUES (?, ?, ?, ?)',
			room,
			storyteller,
			title,
			now
		);
		return shown ? true : 'new';
	}

	/** A room shown here asks for more players until `until` (plan M242). */
	async needPlayers(room: string, until: number): Promise<void> {
		this.sql.exec('INSERT OR REPLACE INTO need (room, until) VALUES (?, ?)', room, until);
	}

	/** Rooms shown in the last evening, newest first; older ones are dropped. */
	async rooms(now: number): Promise<GroupRoom[]> {
		this.sql.exec('DELETE FROM room WHERE at < ?', now - GROUP_GAME_TTL_MS);
		this.sql.exec('DELETE FROM need WHERE until <= ? OR room NOT IN (SELECT room FROM room)', now);
		return this.sql
			.exec<{ room: string; storyteller: string; title: string; at: number; until: number }>(
				`SELECT room.room, storyteller, title, at, COALESCE(until, 0) AS until
				 FROM room LEFT JOIN need ON need.room = room.room ORDER BY at DESC`
			)
			.toArray()
			.map(({ room, storyteller, title, at, until }) => ({
				room,
				storyteller,
				title,
				at,
				needUntil: until
			}));
	}

	/** The owner deletes the group: returns its members and askers, so each can forget it. */
	async erase(): Promise<string[]> {
		const ids = [...(await this.members()), ...(await this.requests()).map((r) => r.id)];
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		// The tables come back, so a later look at the code finds no group rather than failing.
		this.createTables();
		return ids;
	}
}
