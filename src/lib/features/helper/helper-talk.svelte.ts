/**
 * A talk with the Helper about what is on a builder: what was said, the drafts that came back
 * and which of them is in the form. It lasts until the app is closed, so leaving the page or
 * the tab while a draft is being written loses nothing. Nothing of it is stored.
 */
import {
	HELPER_API,
	HELPER_LIMITS,
	type HelperAnswer,
	type HelperAsk,
	type HelperChoice,
	type HelperKind,
	type HelperResponse,
	type HelperStatus
} from '#lib/core/helper/helper.ts';
import { MAX_POST_TITLE } from '#lib/core/forum/forum.ts';
import { PLANS_OPEN } from '#lib/core/payments/plans.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import type { CharacterDraft } from '#lib/features/character-builder/draft.ts';
import type { ModeDraft } from '#lib/features/game-designer/draft.svelte.ts';
import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
import { chosenModel } from './helper-choice.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** Shown to everyone once Pro is sold; to admins until then, as the Plans page is. */
export const helperOn = (): boolean => PLANS_OPEN || account.admin;

/** What this account may do with it; signed out, nothing. */
export const helperStatus = async (): Promise<HelperStatus> =>
	account.user ? await call<HelperStatus>(HELPER_API) : { allowed: false, left: 0 };

type Draft = Record<string, unknown>;
type Said =
	| { by: 'person'; text: string }
	| ({
			by: 'helper';
			text: string;
			/** The model chosen, when it didn't answer and the backup wrote this. */
			insteadOf?: HelperChoice;
	  } & HelperAnswer);

/** `Form`: what the builder keeps, put back by Undo. */
export class HelperTalk<Form> {
	readonly kind: HelperKind;
	#said = $state.raw<readonly Said[]>([]);
	#status = $state.raw<HelperStatus>();
	#asking = $state(false);
	/** Why the last ask failed, kept apart from a load's: a load beside it never clears it. */
	#problem = $state('');
	#loadProblem = $state('');
	/** The draft last put in the form: which one, the form before it, and the form with it. */
	#put = $state.raw<{ at: number; before: Form; after: string }>();
	#owner: string | undefined;
	/** What is typed, kept as the talk is. */
	text = $state('');

	constructor(kind: HelperKind) {
		this.kind = kind;
	}

	get said() {
		return this.#said;
	}
	/** Undefined until the server has answered. */
	get status() {
		return this.#status;
	}
	get asking() {
		return this.#asking;
	}
	get problem() {
		return this.#problem || this.#loadProblem;
	}

	/** Asks what this account may do; another account starts another talk. */
	async load(): Promise<void> {
		const owner = account.user?.id;
		if (owner !== this.#owner) {
			this.#owner = owner;
			this.#status = undefined;
			this.clear();
		}
		try {
			this.#status = await helperStatus();
			this.#loadProblem = '';
		} catch (error) {
			this.#loadProblem = problemOf(error);
		}
	}

	/**
	 * Sends what is typed with the draft it is about: what is in the form (`form`), unless the
	 * Helper's last draft was never put there.
	 */
	async ask(form: Draft | undefined, game?: HelperAsk['game']): Promise<void> {
		const text = this.text.trim();
		if (!text || this.#asking) return;
		const at = this.#said.findLastIndex((said) => said.by === 'helper' && !!said.draft);
		const last = this.#said[at];
		const draft = last?.by === 'helper' && this.#put?.at !== at ? last.draft : form;
		const before = this.#said;
		const owner = this.#owner;
		const model = chosenModel.current;
		this.#said = [...before, { by: 'person', text }];
		this.text = '';
		this.#problem = '';
		this.#loadProblem = '';
		this.#asking = true;
		try {
			const ask: HelperAsk = {
				kind: this.kind,
				model,
				...(game ? { game } : {}),
				turns: this.#said.slice(-HELPER_LIMITS.turns).map(({ by, text }) => ({ by, text })),
				...(draft ? { draft } : {})
			};
			const { answer, backup, ...status } = await call<HelperResponse>(HELPER_API, 'POST', ask);
			if (owner !== this.#owner) return;
			this.#status = status;
			this.#said = [
				...this.#said,
				{ ...answer, by: 'helper', text: answer.reply, ...(backup ? { insteadOf: model } : {}) }
			];
		} catch (error) {
			if (owner !== this.#owner) return;
			// What was typed goes back in the field, to send again.
			this.#said = before;
			this.text = text;
			this.#problem = problemOf(error);
		} finally {
			this.#asking = false;
		}
	}

	/**
	 * Opens the Feedback window filled in to ask for `thing`, which the app can't do (Trevor,
	 * 2026-12-30): the thing, and what the person typed when it first came up. Nothing is sent
	 * until they have read it there and send it.
	 */
	askFor(thing: string): void {
		const named = this.#said.findIndex(
			(said) => said.by === 'helper' && said.missing.includes(thing)
		);
		const asked = this.#said[named - 1]?.text ?? '';
		const words = t('helper.askedFor', { ask: asked });
		reportDialog.show({
			kind: 'enhancement',
			title: thing.slice(0, MAX_POST_TITLE),
			body: thing.length > MAX_POST_TITLE ? `${thing}\n\n${words}` : words
		});
	}

	/** Remembers that the draft at `at` went in the form, for Undo. */
	putIn(at: number, before: Form, after: Form): void {
		this.#put = { at, before, after: JSON.stringify(after) };
	}

	/** Whether the form is as the draft at `at` left it, so Undo loses nothing written since. */
	isIn(at: number, form: Form): boolean {
		return this.#put?.at === at && this.#put.after === JSON.stringify(form);
	}

	/** The form as it was before the draft, which is then no longer in it. */
	takeOut(): Form | undefined {
		const before = this.#put?.before;
		this.#put = undefined;
		return before;
	}

	/** Starts again, as the builder does when it is cleared or something else is opened on it. */
	clear(): void {
		this.#said = [];
		this.#put = undefined;
		this.#problem = '';
		this.text = '';
	}
}

export const problemOf = (error: unknown): string =>
	error instanceof AccountApiError ? error.message : t('account.api.unreachable');

export const characterTalk = new HelperTalk<CharacterDraft>('character');
export const gameTalk = new HelperTalk<ModeDraft>('game');
