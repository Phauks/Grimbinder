import type { BesidePlacement } from './beside.ts';
import { PanelLayout } from './panel-layout.svelte.ts';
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

	/** Which views are out of the pane, in places of their own beside the board. */
	readonly layout: PanelLayout<V>;

	/**
	 * Every subject's views, the first of each chosen to start with; the first subject chosen.
	 * `panels` names this screen's own arrangement of them, and the views that never leave the
	 * pane; without it nothing moved is remembered.
	 */
	constructor(
		all: { readonly [K in S]: readonly V[] },
		panels: { key?: string; stay: readonly V[] }
	) {
		this.#all = all;
		const subjects = Object.keys(all) as S[];
		const views = subjects.flatMap((s) => all[s]);
		this.layout = new PanelLayout(
			panels.key,
			views.filter((view) => !panels.stay.includes(view)),
			(view) => this.turnTo(view)
		);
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

	/** Closed beside the board, down to its tabs. In its own window it is whole. */
	get shut(): boolean {
		return this.layout.shut && !!this.beside && !this.own.out;
	}

	/** The subject a view belongs to; the first subject for a view none has. */
	subjectOf(view: V): S {
		const subjects = Object.keys(this.#all) as S[];
		return subjects.find((s) => this.#all[s].includes(view)) ?? subjects[0];
	}

	/** The view now chosen, in the chosen subject; never one out of the pane. */
	get view(): V {
		const chosen = this.views[this.subject];
		if (!this.layout.holds(chosen)) return chosen;
		const inside = (views: readonly V[]) => views.find((view) => !this.layout.holds(view));
		const others = (Object.keys(this.#all) as S[]).flatMap((s) => this.#all[s]);
		return inside(this.#all[this.subject]) ?? inside(others) ?? chosen;
	}

	/** Turns to a view without opening the pane on a phone; one out of the pane comes to the front. */
	turnTo(view: V): void {
		if (this.layout.holds(view)) return this.layout.turn(view);
		const subject = this.subjectOf(view);
		this.views[subject] = view;
		this.subject = subject;
	}

	/** Whether the view shows now: beside the board, or open over the board on a phone. */
	shows(view: V): boolean {
		return (
			this.layout.fronts(view) || (this.view === view && !this.shut && (!!this.beside || this.open))
		);
	}

	/** A view's tab was pressed: turns to it, and opens the closed pane at it. */
	pick(view: V): void {
		this.turnTo(view);
		if (this.shut && !this.layout.holds(view)) this.layout.shut = false;
	}

	show(view: V): void {
		this.pick(view);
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
