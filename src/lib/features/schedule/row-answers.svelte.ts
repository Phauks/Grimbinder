import { clashingGame, type ScheduleSummary } from '#lib/core/schedule/schedule.ts';
import { AccountApiError } from '#lib/features/account/account-api.ts';
import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { giveAnswer, type Answer } from './answers.ts';
import { refusedText } from './schedule-text.ts';

/**
 * Answering games from a list of them (Coming up, Join game's Find a game): which row's answer is
 * being saved, and the clash with another game of the account's to ask about first (plan M242).
 * The list draws `ClashConfirm` from it, and an `AnswerSelect` in each row.
 */
export class RowAnswers {
	/** Rows whose answer is being changed. */
	busy = $state<Record<string, boolean>>({});
	/** An answer waiting while you're asked about a clash. */
	asking = $state.raw<{ game: ScheduleSummary; clash: ScheduleSummary }>();
	askingOpen = $state(false);
	readonly #own: () => readonly ScheduleSummary[];
	readonly #read: () => Promise<void>;
	/** The last reading of the lists: saying Going waits for it, as your own games come last. */
	#reading: Promise<void> = Promise.resolve();

	constructor(list: {
		/** The account's own games, for a clash. */
		own: () => readonly ScheduleSummary[];
		/** Reads the list again. */
		read: () => Promise<void>;
	}) {
		this.#own = list.own;
		this.#read = list.read;
	}

	load = (): Promise<void> => (this.#reading = this.#read());

	clash(game: ScheduleSummary): ScheduleSummary | undefined {
		return clashingGame(game, this.#own());
	}

	/** Going after all, though the two are close. */
	goAnyway = (): void => {
		if (this.asking) void this.answer(this.asking.game, 'going', true);
	};

	async answer(game: ScheduleSummary, value: Answer | '', asked = false): Promise<void> {
		if (!(await ensureSignedIn(t('schedule.signInBody')))) return;
		this.busy[game.id] = true;
		try {
			if (value === 'going' && !asked) {
				await this.#reading;
				const clash = this.clash(game);
				if (clash) {
					this.asking = { game, clash };
					this.askingOpen = true;
					return;
				}
			}
			const full = game.role !== 'going' && game.going >= game.seats;
			const change = await giveAnswer(game.id, value, full);
			if (!change.ok) toast(refusedText(change));
			await this.load();
		} catch (e) {
			toast(e instanceof AccountApiError ? e.message : t('schedule.loadFailed'));
		} finally {
			this.busy[game.id] = false;
		}
	}
}
