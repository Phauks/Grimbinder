import type { BesidePlacement } from './beside.ts';
import { PaneWindow } from './pane-window.svelte.ts';

/**
 * What a game screen's pane shows (PaneScreen, SubjectPane): a subject, and in each subject the
 * view last chosen there. Where the screen is wide the pane is beside the board, always shown;
 * on a phone it is over the board, opened from the bar along the bottom (Trevor, 2026-12-17,
 * "B Bottom tabs", the same for players and Storytellers). Each role keeps its own choice: the
 * Storyteller's pane (room/side-pane.svelte.ts) and the player's (player/player-pane.svelte.ts).
 */
export class PaneChoice<S extends string, V extends string> {
	readonly #all: { readonly [K in S]: readonly V[] };
	/** On a phone the pane is over the board; beside the board it is always shown. */
	open = $state(false);
	subject = $state() as S;
	/** Each subject keeps the view last chosen in it. */
	views = $state() as { [K in S]: V };
	/**
	 * Where the pane is beside the board, so always shown: down its side, or under it on an
	 * upright tablet; undefined on a phone (set by the screen that lays it out).
	 */
	beside = $state<BesidePlacement>();
	/** The pane's own window, on a computer. */
	readonly own = new PaneWindow();

	/** Every subject's views, the first of each chosen to start with; the first subject chosen. */
	constructor(all: { readonly [K in S]: readonly V[] }) {
		this.#all = all;
		const subjects = Object.keys(all) as S[];
		this.subject = subjects[0];
		this.views = Object.fromEntries(subjects.map((s) => [s, all[s][0]])) as { [K in S]: V };
	}

	/**
	 * Where the pane counts as being, for a screen with room for it at `at`: while it is in its own
	 * window it is always shown, down its side, however narrow the board's window is made.
	 */
	placed(at: BesidePlacement | undefined): BesidePlacement | undefined {
		return this.own.out ? 'side' : at;
	}

	/** The subject a view belongs to; the first subject for a view none has. */
	subjectOf(view: V): S {
		const subjects = Object.keys(this.#all) as S[];
		return subjects.find((s) => this.#all[s].includes(view)) ?? subjects[0];
	}

	/** The view now chosen, in the chosen subject. */
	get view(): V {
		return this.views[this.subject];
	}

	/** Turns to a view without opening the pane on a phone. */
	turnTo(view: V): void {
		const subject = this.subjectOf(view);
		this.views[subject] = view;
		this.subject = subject;
	}

	/** Whether the view shows now: beside the board, or open over the board on a phone. */
	shows(view: V): boolean {
		return this.view === view && (!!this.beside || this.open);
	}

	show(view: V): void {
		this.turnTo(view);
		this.open = true;
	}

	/** Back to the board: the phone's pane over the board closes; beside it nothing changes. */
	hide(): void {
		this.open = false;
	}

	/** The phone bar's chosen tab: the board, or the subject shown over it. */
	get tab(): S | 'board' {
		return this.open ? this.subject : 'board';
	}

	choose(tab: S | 'board'): void {
		if (tab === 'board') this.hide();
		else {
			this.subject = tab;
			this.open = true;
		}
	}
}
