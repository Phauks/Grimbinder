import {
	DAY_MS,
	MAX_KEPT_POLLS,
	MAX_OPEN_POLLS,
	POLL_KEPT_MS,
	type Poll,
	type PollDraft,
	type PollKind
} from '../../src/lib/core/polls/polls.ts';

/** A poll and who posted it, for the route to name and to say who may end it. */
export interface PostedPoll extends Poll {
	by: string;
}

type Row = {
	id: number;
	by: string;
	question: string;
	kind: PollKind;
	answers: string;
	ends_at: number;
};

/**
 * A group's polls (core/polls), kept in the group's own storage (FriendGroup), which checks who
 * is a member. Who picked what stays here: it only leaves as counts, and as each member's own.
 */
export class GroupPolls {
	constructor(private readonly sql: SqlStorage) {}

	createTables(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS poll (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				by TEXT NOT NULL,
				question TEXT NOT NULL,
				kind TEXT NOT NULL,
				answers TEXT NOT NULL,
				ends_at INTEGER NOT NULL
			);
			-- An answer by its place in the poll's list.
			CREATE TABLE IF NOT EXISTS pick (
				poll INTEGER NOT NULL,
				answer INTEGER NOT NULL,
				who TEXT NOT NULL,
				PRIMARY KEY (poll, answer, who)
			);
		`);
	}

	private view({ id, by, question, kind, answers, ends_at: endsAt }: Row, me: string, now: number) {
		const picks = this.sql
			.exec<{ answer: number; who: string }>('SELECT answer, who FROM pick WHERE poll = ?', id)
			.toArray();
		return {
			id,
			by,
			question,
			kind,
			answers: (JSON.parse(answers) as string[]).map((value, i) => {
				const who = picks.filter(({ answer }) => answer === i).map((pick) => pick.who);
				return { value, picks: who.length, mine: who.includes(me) };
			}),
			voted: new Set(picks.map(({ who }) => who)).size,
			endsAt,
			ended: endsAt <= now
		} satisfies PostedPoll;
	}

	private row(id: number): Row | undefined {
		return this.sql.exec<Row>('SELECT * FROM poll WHERE id = ?', id).toArray()[0];
	}

	/** The open ones first, then those that ended, the newest first in each. */
	list(me: string, now: number): PostedPoll[] {
		return this.sql
			.exec<Row>('SELECT * FROM poll WHERE ends_at > ? ORDER BY id DESC', now - POLL_KEPT_MS)
			.toArray()
			.map((row) => this.view(row, me, now))
			.sort((a, b) => Number(a.ended) - Number(b.ended));
	}

	/** False when the group has as many open as it can. */
	post(by: string, { question, kind, answers, days }: PollDraft, now: number): boolean {
		const { n } = this.sql
			.exec<{ n: number }>('SELECT COUNT(*) AS n FROM poll WHERE ends_at > ?', now)
			.one();
		if (n >= MAX_OPEN_POLLS) return false;
		this.sql.exec(
			'INSERT INTO poll (by, question, kind, answers, ends_at) VALUES (?, ?, ?, ?, ?)',
			by,
			question,
			kind,
			JSON.stringify(answers),
			now + days * DAY_MS
		);
		const over = this.sql
			.exec<{ id: number }>(
				'SELECT id FROM poll ORDER BY ends_at > ? DESC, id DESC LIMIT -1 OFFSET ?',
				now,
				MAX_KEPT_POLLS
			)
			.toArray();
		for (const { id } of over) this.drop('id = ?', id);
		return true;
	}

	/** Picks an answer or takes the pick back; false when the poll ended or has no such answer. */
	pick(me: string, id: number, answer: number, on: boolean, now: number): boolean {
		const row = this.row(id);
		if (!row || row.ends_at <= now) return false;
		if ((JSON.parse(row.answers) as string[])[answer] === undefined) return false;
		this.sql.exec(
			on
				? 'INSERT OR IGNORE INTO pick (poll, answer, who) VALUES (?, ?, ?)'
				: 'DELETE FROM pick WHERE poll = ? AND answer = ? AND who = ?',
			id,
			answer,
			me
		);
		return true;
	}

	/** Whether `me` may end or delete it: their own, or any for the group's owner. */
	private mayChange(me: string, id: number, owner: boolean): boolean {
		const row = this.row(id);
		return !!row && (owner || row.by === me);
	}

	/** Ends a poll now; one that ended stays as it is. */
	end(me: string, id: number, owner: boolean, now: number): boolean {
		if (!this.mayChange(me, id, owner)) return false;
		this.sql.exec('UPDATE poll SET ends_at = ? WHERE id = ? AND ends_at > ?', now, id, now);
		return true;
	}

	delete(me: string, id: number, owner: boolean): boolean {
		if (!this.mayChange(me, id, owner)) return false;
		this.drop('id = ?', id);
		return true;
	}

	/** Who posted it, for a report of it. */
	author(id: number): string | undefined {
		return this.row(id)?.by;
	}

	/** Its question and answers, for a report of it. */
	words(id: number): string | undefined {
		const row = this.row(id);
		if (!row) return undefined;
		const answers = (JSON.parse(row.answers) as string[]).map((value) =>
			row.kind === 'times' ? new Date(Number(value)).toISOString() : value
		);
		return [row.question, ...answers].join('\n');
	}

	private drop(where: string, value: SqlStorageValue): void {
		this.sql.exec(`DELETE FROM pick WHERE poll IN (SELECT id FROM poll WHERE ${where})`, value);
		this.sql.exec(`DELETE FROM poll WHERE ${where}`, value);
	}

	/** Someone is out of the group: their polls go, and what they picked in others. */
	forget(id: string): void {
		this.drop('by = ?', id);
		this.sql.exec('DELETE FROM pick WHERE who = ?', id);
	}

	/** Deletes those that ended long enough ago; when the next one is due, if any is left. */
	sweep(now: number): number | undefined {
		this.drop('ends_at <= ?', now - POLL_KEPT_MS);
		const { at } = this.sql
			.exec<{ at: number | null }>('SELECT MIN(ends_at) AS at FROM poll')
			.one();
		return at === null ? undefined : at + POLL_KEPT_MS;
	}
}
