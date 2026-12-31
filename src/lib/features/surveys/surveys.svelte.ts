/**
 * The surveys running now and the one this device shows (SurveyHere.svelte, in the root layout).
 * Which one fits is worked out here (core/surveys/due.ts); only what someone answers is sent.
 */
import { triesAgain } from '#lib/core/promo/rewards.ts';
import {
	dueSurvey,
	waitingSurvey,
	withoutOld,
	type MySurvey,
	type SurveyFacts,
	type SurveyRecord
} from '#lib/core/surveys/due.ts';
import type { Answers } from '#lib/core/surveys/questions.ts';
import type {
	AnswerDevice,
	LiveSurvey,
	SurveyAnswer,
	SurveyGift,
	SurveyGiftRefusal
} from '#lib/core/surveys/survey.ts';
import { randomHex } from '#lib/core/codes/random-hex.ts';
import { buildInfo } from '#lib/build-info.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { refusalOf } from '#lib/features/codes/codes-api.ts';
import { addGivenItems } from '#lib/features/codes/given-items.ts';
import { startsWithMouse } from '#lib/ui/using-mouse.svelte.ts';
import { changeRecord, readRecord } from './moments.ts';
import { claimGift, countSeen, fetchSurveys, sendAnswer } from './surveys-api.ts';
import { surveySwitch } from './survey-switch.svelte.ts';

const FRESH_MS = 60 * 60 * 1000;
/** The shorter side of a tablet's screen, in CSS pixels. */
const TABLET_SIDE = 600;

export function thisDevice(): AnswerDevice {
	if (startsWithMouse()) return 'computer';
	return Math.min(screen.width, screen.height) >= TABLET_SIDE ? 'tablet' : 'phone';
}

/** What has become of the gift for the survey on screen. */
export type GiftState =
	| { state: 'none' }
	/** Asking the server for it. */
	| { state: 'coming' }
	| { state: 'sign-in' }
	| { state: 'got'; gift: SurveyGift }
	| { state: 'refused'; refusal: SurveyGiftRefusal }
	/** The server couldn't be reached, or couldn't give all of it: worth another try. */
	| { state: 'failed' };

class Surveys {
	#live = $state.raw<readonly LiveSurvey[]>([]);
	#record = $state.raw<SurveyRecord>(readRecord());
	showing = $state.raw<LiveSurvey>();
	gift = $state.raw<GiftState>({ state: 'none' });
	/** Whether a card may show where the person is now, as SurveyHere sees it. */
	clear = $state(false);
	#askedAt = 0;
	#askedAs: string | undefined;
	/** The newest answer that hasn't arrived, and the sending of it: one goes after another. */
	#unsent: SurveyAnswer | undefined;
	#sending: Promise<void> = Promise.resolve();

	/** Any that this device could still show, so nothing is timed for nothing. */
	get any(): boolean {
		return this.#live.length > 0;
	}
	/** One that was closed before its end, or whose gift is still to come. */
	get waiting(): LiveSurvey | undefined {
		return waitingSurvey(this.#live, this.#record, Date.now());
	}
	mine(id: string): MySurvey | undefined {
		return this.#record.mine[id];
	}

	/** Asks which are running, when it hasn't lately; never while surveys are turned off. */
	async load(): Promise<void> {
		if (!surveySwitch.on) {
			this.#live = [];
			this.#askedAt = 0;
			this.close();
			return;
		}
		const who = account.admin ? account.user?.id : '';
		if (this.#askedAs === who && Date.now() - this.#askedAt < FRESH_MS) return;
		this.#askedAt = Date.now();
		this.#askedAs = who;
		try {
			const live = await fetchSurveys(account.admin);
			if (!surveySwitch.on) return;
			this.#record = changeRecord((record) => withoutOld(record, live));
			this.#live = live;
		} catch {
			// Offline, say: asked again the next time.
			this.#askedAt = 0;
		}
	}

	/** Shows the one that is due, if any. */
	check(facts: SurveyFacts): void {
		if (this.showing || !surveySwitch.on) return;
		const due = dueSurvey(this.#live, (this.#record = readRecord()), facts, Date.now());
		if (due) this.open(due);
	}

	open(survey: LiveSurvey): void {
		const before = this.mine(survey.id);
		this.gift = { state: 'none' };
		if (!before) {
			this.#keep(survey.id, { shown: Date.now(), answers: {}, done: false, gift: false });
			countSeen(survey.id);
		}
		this.showing = survey;
		if (before?.gift) void this.claim();
	}
	close(): void {
		this.showing = undefined;
	}

	#keep(id: string, change: Partial<MySurvey>): MySurvey {
		const blank: MySurvey = { shown: Date.now(), answers: {}, done: false, gift: false };
		this.#record = changeRecord((record) => ({
			...record,
			mine: { ...record.mine, [id]: { ...blank, ...record.mine[id], ...change } }
		}));
		return this.#record.mine[id];
	}

	/** Sends the answers so far; at the end, asks for the gift. */
	answer(answers: Answers, done: boolean, back: boolean): void {
		const survey = this.showing;
		if (!survey) return;
		const { id } = survey;
		const token = this.mine(id)?.token ?? randomHex(16);
		const gift = done && survey.gives.length > 0;
		this.#keep(id, { token, answers, done, gift });
		const sent: SurveyAnswer = {
			id,
			token,
			answers,
			done,
			device: thisDevice(),
			version: buildInfo.version,
			back
		};
		this.#unsent = sent;
		void this.#send();
		if (gift) void this.claim();
	}

	/** Never throws: what didn't arrive goes with the next answer, or before the gift is claimed. */
	#send(): Promise<void> {
		this.#sending = this.#sending.then(async () => {
			const sent = this.#unsent;
			if (!sent) return;
			try {
				await sendAnswer(sent);
				if (this.#unsent === sent) this.#unsent = undefined;
			} catch {
				// Kept to try again.
			}
		});
		return this.#sending;
	}

	/** The gift for the survey on screen, now or once they are signed in. */
	async claim(): Promise<void> {
		const { showing } = this;
		if (!showing) return;
		if (account.status !== 'signed-in') {
			this.gift = { state: 'sign-in' };
			return;
		}
		this.gift = { state: 'coming' };
		const gift = await this.#claim(showing.id);
		if (this.showing?.id === showing.id) this.gift = gift;
	}

	async #claim(id: string): Promise<GiftState> {
		const mine = this.mine(id);
		if (!mine?.token) return { state: 'none' };
		try {
			await this.#send();
			const gift = await claimGift(id, mine.token);
			await addGivenItems(gift);
			void account.refresh();
			if (gift.results.some(triesAgain)) return { state: 'failed' };
			this.#keep(id, { gift: false });
			return { state: 'got', gift };
		} catch (e) {
			const refusal = refusalOf<SurveyGiftRefusal>(e);
			if (!refusal) return { state: 'failed' };
			this.#keep(id, { gift: false });
			return { state: 'refused', refusal };
		}
	}

	/** Gifts that waited for them to sign in; gives what arrived. */
	async claimWaiting(): Promise<SurveyGift[]> {
		const waiting = Object.entries(this.#record.mine).filter(([, { gift }]) => gift);
		const got: SurveyGift[] = [];
		for (const [id] of waiting) {
			if (this.showing?.id === id) {
				await this.claim();
				continue;
			}
			const gift = await this.#claim(id);
			if (gift.state === 'got') got.push(gift.gift);
		}
		return got;
	}
}

export const surveys = new Surveys();
