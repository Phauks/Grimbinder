/**
 * Every survey admins made (src/lib/core/surveys/survey.ts), in one SQLite Durable Object
 * (`idFromName('all')`) of the shared data Worker: its settings, the answers and who got its gift.
 *
 * An answer carries no account, unless the person said the admins can write back, and nothing ties
 * a gift to the answers it was for: they are in tables of their own, each with only the day it
 * came, kept in the order of random keys rather than as they were written.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	answeredAll,
	askedOf,
	readAnswers,
	type Answer,
	type Answers
} from '../../src/lib/core/surveys/questions.ts';
import {
	liveSurvey,
	surveyState,
	type AnswerDevice,
	type LiveSurvey,
	type SurveyGiftRefusal,
	type SurveySettings,
	type SurveySummary
} from '../../src/lib/core/surveys/survey.ts';
import type { Reward } from '../../src/lib/core/promo/rewards.ts';
import { randomToken, sha256 } from '../account/crypto.ts';
import type { KeptUse, PromoPerson } from '../promo/book.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** All that is kept of when something came. */
const dayOf = (at: number): number => Math.floor(at / DAY_MS);

interface SurveyRow extends Record<string, SqlStorageValue> {
	id: string;
	settings: string;
	is_on: number;
	made_at: number;
	changed_at: number;
	seen: number;
	started: number;
	finished: number;
	gifts: number;
}
interface AnswerRow extends Record<string, SqlStorageValue> {
	id: string;
	survey: string;
	day: number;
	answers: string;
	done: number;
	gifted: number;
	device: string;
	version: string;
	account: string | null;
}
interface GiftRow extends Record<string, SqlStorageValue> {
	id: string;
	survey: string;
	person: string;
	owner: string;
	account: string | null;
	day: number;
	gives: string;
	results: string;
}

/** What a device sent, read but for the answers, which only the survey can check. */
export interface NewAnswer {
	token: string;
	answers: unknown;
	done: boolean;
	device: AnswerDevice;
	version: string;
	/** With "You can write back to me". */
	account: string | null;
}
export type SurveyClaim = { ok: true; use: KeptUse; name: string } | SurveyGiftRefused;
interface SurveyGiftRefused {
	ok: false;
	refusal: SurveyGiftRefusal;
}
const refused = (refusal: SurveyGiftRefusal): SurveyGiftRefused => ({ ok: false, refusal });

const keptUse = ({ id, gives, results }: GiftRow): KeptUse => ({
	id,
	gives: JSON.parse(gives) as Reward[],
	results: JSON.parse(results) as KeptUse['results']
});

export class SurveyBook extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: unknown) {
		super(ctx, env as never);
		this.sql = ctx.storage.sql;
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS survey (
				id TEXT PRIMARY KEY,
				-- SurveySettings as JSON.
				settings TEXT NOT NULL,
				is_on INTEGER NOT NULL DEFAULT 1,
				made_at INTEGER NOT NULL,
				-- When it was last switched on or off.
				changed_at INTEGER NOT NULL,
				-- Counted here, so they stand once the answers and gifts themselves are gone.
				seen INTEGER NOT NULL DEFAULT 0,
				started INTEGER NOT NULL DEFAULT 0,
				finished INTEGER NOT NULL DEFAULT 0,
				gifts INTEGER NOT NULL DEFAULT 0
			);
			CREATE TABLE IF NOT EXISTS answer (
				-- The hash of the token the device made up for this survey.
				id TEXT PRIMARY KEY,
				survey TEXT NOT NULL,
				day INTEGER NOT NULL,
				answers TEXT NOT NULL,
				done INTEGER NOT NULL,
				-- Its gift was given: not to whom.
				gifted INTEGER NOT NULL DEFAULT 0,
				device TEXT NOT NULL,
				version TEXT NOT NULL,
				-- NULL unless they said the admins can write back.
				account TEXT
			) WITHOUT ROWID;
			CREATE INDEX IF NOT EXISTS answer_survey ON answer (survey);
			CREATE TABLE IF NOT EXISTS gift (
				id TEXT PRIMARY KEY,
				survey TEXT NOT NULL,
				-- Their mailbox and their account, scrambled with this object's secret and the survey.
				person TEXT NOT NULL,
				owner TEXT NOT NULL,
				-- NULL a year later.
				account TEXT,
				day INTEGER NOT NULL,
				-- The rewards as they were then, and a RewardResult for each, as JSON.
				gives TEXT NOT NULL,
				results TEXT NOT NULL
			) WITHOUT ROWID;
			CREATE UNIQUE INDEX IF NOT EXISTS gift_person ON gift (survey, person);
			CREATE TABLE IF NOT EXISTS secret (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL);
		`);
		this.sql.exec('INSERT OR IGNORE INTO secret (id, value) VALUES (1, ?)', randomToken());
	}

	#rows(): SurveyRow[] {
		return this.sql
			.exec<SurveyRow>('SELECT * FROM survey ORDER BY made_at DESC, rowid DESC')
			.toArray();
	}

	#summary(row: SurveyRow): SurveySummary {
		const { id, settings, is_on, made_at, seen, started, finished, gifts } = row;
		return {
			id,
			settings: JSON.parse(settings) as SurveySettings,
			on: is_on === 1,
			madeAt: made_at,
			seen,
			started,
			finished,
			gifts
		};
	}

	#survey(id: string): SurveySummary | undefined {
		const [row] = this.sql.exec<SurveyRow>('SELECT * FROM survey WHERE id = ?', id).toArray();
		return row && this.#summary(row);
	}

	#answer(id: string, survey: string): AnswerRow | undefined {
		return this.sql
			.exec<AnswerRow>('SELECT * FROM answer WHERE id = ? AND survey = ?', id, survey)
			.toArray()[0];
	}

	async #scrambled(survey: string, who: string): Promise<string> {
		const { value } = this.sql.exec<{ value: string }>('SELECT value FROM secret').one();
		return sha256(`${value}:${survey}:${who}`);
	}

	/** Those running now, the oldest first; the ones for admins only when `admin`. */
	async live(now: number, admin: boolean): Promise<LiveSurvey[]> {
		return this.#rows()
			.map((row) => this.#summary(row))
			.filter(
				({ settings, on, started }) =>
					surveyState(settings, on, started, now) === 'on' && (admin || settings.who !== 'admins')
			)
			.map(({ id, settings, gifts }) => liveSurvey(id, settings, gifts))
			.reverse();
	}

	async seen(id: string): Promise<void> {
		this.sql.exec('UPDATE survey SET seen = seen + 1 WHERE id = ? AND is_on = 1', id);
	}

	/**
	 * Keeps what someone answered so far, in place of what they sent before with the same token.
	 * Someone who began may finish after the survey stopped. False when it takes no answer.
	 */
	async answer(survey: string, sent: NewAnswer, now: number): Promise<boolean> {
		const id = await sha256(`${survey}:${sent.token}`);
		const found = this.#survey(survey);
		if (!found) return false;
		const { settings, on, started } = found;
		const before = this.#answer(id, survey);
		if (!before && surveyState(settings, on, started, now) !== 'on') return false;
		const answers = readAnswers(settings.questions, sent.answers);
		if (!answers) return false;
		const done = before?.done === 1 || (sent.done && answeredAll(settings.questions, answers));
		this.sql.exec(
			`INSERT INTO answer (id, survey, day, answers, done, device, version, account)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT (id) DO UPDATE SET
			   answers = excluded.answers, done = excluded.done, account = excluded.account`,
			id,
			survey,
			dayOf(now),
			JSON.stringify(answers),
			done ? 1 : 0,
			sent.device,
			sent.version,
			settings.back ? sent.account : null
		);
		this.sql.exec(
			'UPDATE survey SET started = started + ?, finished = finished + ? WHERE id = ?',
			before ? 0 : 1,
			done && !before?.done ? 1 : 0,
			survey
		);
		return true;
	}

	/**
	 * The gift for a finished answer, once for each person and each answer. Its rewards read as
	 * `failed` until `settle` says what became of each; asked again, it is the same gift.
	 */
	async claim(
		survey: string,
		token: string,
		person: PromoPerson,
		now: number
	): Promise<SurveyClaim> {
		const id = await sha256(`${survey}:${token}`);
		const who = await this.#scrambled(survey, person.mailbox);
		const owner = await this.#scrambled(survey, person.account);
		const found = this.#survey(survey);
		if (!found) return refused('gone');
		const { name, gives, giftPeople } = found.settings;
		const [had] = this.sql
			.exec<GiftRow>('SELECT * FROM gift WHERE survey = ? AND person = ?', survey, who)
			.toArray();
		if (had) return had.owner === owner ? { ok: true, use: keptUse(had), name } : refused('yours');
		const answer = this.#answer(id, survey);
		if (!answer || answer.gifted) return refused('gone');
		if (!answer.done) return refused('unfinished');
		if (!gives.length || (giftPeople !== null && found.gifts >= giftPeople))
			return refused('none-left');
		const use: KeptUse = {
			id: randomToken(12),
			gives,
			results: gives.map(() => ({ state: 'failed' }))
		};
		this.sql.exec(
			`INSERT INTO gift (id, survey, person, owner, account, day, gives, results)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			use.id,
			survey,
			who,
			owner,
			person.account,
			dayOf(now),
			JSON.stringify(use.gives),
			JSON.stringify(use.results)
		);
		this.sql.exec('UPDATE answer SET gifted = 1 WHERE id = ?', id);
		this.sql.exec('UPDATE survey SET gifts = gifts + 1 WHERE id = ?', survey);
		return { ok: true, use, name };
	}

	async settle(gift: string, results: KeptUse['results']): Promise<void> {
		this.sql.exec('UPDATE gift SET results = ? WHERE id = ?', JSON.stringify(results), gift);
	}

	/** The newest first. */
	async list(): Promise<SurveySummary[]> {
		return this.#rows().map((row) => this.#summary(row));
	}

	/** With every answer, the newest day first and in no order within it; never who got a gift. */
	async details(id: string) {
		const survey = this.#survey(id);
		if (!survey) return undefined;
		const answers = this.sql
			.exec<AnswerRow>('SELECT * FROM answer WHERE survey = ? ORDER BY day DESC, id', id)
			.toArray()
			.map((row) => ({
				id: row.id,
				answers: JSON.parse(row.answers) as Answers,
				done: row.done === 1,
				device: row.device as AnswerDevice,
				version: row.version,
				account: row.account
			}));
		return { ...survey, answers };
	}

	/** Its id. */
	async make(settings: SurveySettings, now: number): Promise<string> {
		const id = randomToken(9);
		this.sql.exec(
			'INSERT INTO survey (id, settings, made_at, changed_at) VALUES (?, ?, ?, ?)',
			id,
			JSON.stringify(settings),
			now,
			now
		);
		return id;
	}

	/** Its questions stay once someone answered them, so no answer changes meaning. */
	async change(id: string, settings: SurveySettings): Promise<boolean> {
		const old = this.#survey(id);
		if (!old) return false;
		const questions = old.started > 0 ? old.settings.questions : settings.questions;
		this.sql.exec(
			'UPDATE survey SET settings = ? WHERE id = ?',
			JSON.stringify({ ...settings, questions } satisfies SurveySettings),
			id
		);
		return true;
	}

	/** Its name, or undefined when it is gone. */
	async turn(id: string, on: boolean, now: number): Promise<string | undefined> {
		this.sql.exec(
			'UPDATE survey SET is_on = ?, changed_at = ? WHERE id = ? AND is_on <> ?',
			on ? 1 : 0,
			now,
			id,
			on ? 1 : 0
		);
		return this.#survey(id)?.settings.name;
	}

	/** Deletes the survey and its answers; people keep what they got. Its name, if it was there. */
	async remove(id: string): Promise<string | undefined> {
		const name = this.#survey(id)?.settings.name;
		for (const table of ['answer', 'gift'])
			this.sql.exec(`DELETE FROM ${table} WHERE survey = ?`, id);
		this.sql.exec('DELETE FROM survey WHERE id = ?', id);
		return name;
	}

	/** Deletes one answer, which then doesn't count. The survey's name, if it was there. */
	async dropAnswer(survey: string, id: string): Promise<string | undefined> {
		const row = this.#answer(id, survey);
		if (!row) return undefined;
		this.sql.exec('DELETE FROM answer WHERE id = ?', id);
		this.sql.exec(
			'UPDATE survey SET started = started - 1, finished = finished - ? WHERE id = ?',
			row.done,
			survey
		);
		return this.#survey(survey)?.settings.name;
	}

	/** For "Download my data": never an admin's name for a survey. */
	async keptOf(account: string) {
		const gifts = this.sql
			.exec<GiftRow>('SELECT * FROM gift WHERE account = ? ORDER BY day', account)
			.toArray()
			.map((row) => ({ ...keptUse(row), at: row.day * DAY_MS }));
		const answers = this.sql
			.exec<AnswerRow>('SELECT * FROM answer WHERE account = ? ORDER BY day', account)
			.toArray()
			.flatMap((row) => {
				const questions = this.#survey(row.survey)?.settings.questions;
				const given = JSON.parse(row.answers) as Answers;
				if (!questions) return [];
				return {
					at: row.day * DAY_MS,
					device: row.device,
					version: row.version,
					answers: askedOf(questions, given).flatMap(({ id, ask, kind, choices }) => {
						const answer = given[id] as Answer | undefined;
						if (answer === undefined) return [];
						const chosen =
							kind === 'one' || kind === 'any'
								? [answer].flat().map((n) => choices[Number(n)])
								: answer;
						return { question: ask, answer: chosen };
					})
				};
			});
		return { gifts, answers };
	}

	/** The account is deleted: answers with its name go, and its gifts are nobody's. */
	async forget(account: string): Promise<void> {
		this.sql.exec('DELETE FROM answer WHERE account = ?', account);
		for (const { id } of this.#rows()) {
			const owner = await this.#scrambled(id, account);
			this.sql.exec('DELETE FROM gift WHERE survey = ? AND owner = ?', id, owner);
		}
	}

	/**
	 * Forgets answers and who got a gift before `before`, and all of a survey nobody could answer
	 * since. The scrambled mailbox stays that long, as it keeps a gift to one a person.
	 */
	async dropBefore(before: number): Promise<void> {
		const day = dayOf(before);
		this.sql.exec('DELETE FROM answer WHERE day < ?', day);
		this.sql.exec(
			`UPDATE gift SET account = NULL, gives = '[]', results = '[]' WHERE day < ?`,
			day
		);
		for (const row of this.#rows()) {
			const { settings, on, started } = this.#summary(row);
			const state = surveyState(settings, on, started, before);
			const [answered] = this.sql
				.exec('SELECT 1 FROM answer WHERE survey = ? LIMIT 1', row.id)
				.toArray();
			const over =
				state === 'ended' ||
				(state === 'off' && row.changed_at < before) ||
				(state === 'full' && row.made_at < before);
			if (over && !answered) await this.remove(row.id);
		}
	}
}
