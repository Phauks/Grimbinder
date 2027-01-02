import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { inAppFrame } from './host-storage.ts';
import { PaneChoice } from '#lib/ui/layout/pane-choice.svelte.ts';

/**
 * The Storyteller's pane beside the board (plan M86; the grim as the home screen, Trevor
 * 2026-11-16: "make the grim the home screen"). Where the screen is wide it is always shown, so
 * the board never changes size; on a phone it covers the board, its subject picked from the bar
 * along the bottom (Trevor, 2026-12-17, "B Bottom tabs").
 *
 * Three subjects, each with its own views (Trevor, 2026-11-18: "only game, players, and more"),
 * all in one rail beside the board (Trevor, 2026-12-22, "A: one side rail"). The pane is also
 * where the board's ⋯ menu went, so the Soundboard and the session's start and end are views of
 * More, with Theme, the board's looks beside the board itself (Trevor, 2026-11-18). History is
 * Game's last view (Trevor, 2026-11-19), so More fits a phone without its own ⋯.
 */
export const PANE_VIEWS = {
	game: ['day', 'night', 'votes', 'bluffs', 'script', 'history'],
	players: ['players', 'towns', 'places', 'chat', 'transcript', 'call', 'notes'],
	more: ['rulings', 'seats', 'sounds', 'theme', 'session']
} as const;

export type PaneSubject = keyof typeof PANE_VIEWS;
export type PaneView = (typeof PANE_VIEWS)[PaneSubject][number];

/**
 * The pane's subjects, as a phone's bar (PaneScreen) names them and the rail groups its views.
 * A spectator has no Players. Players counts what waits from them, who waits to come in, and a call that needs a look.
 */
export function paneSubjects(
	/** Answers to the Storyteller's question about a ruling, not looked at yet. */
	answers: number,
	watching: boolean,
	waiting: { unread: number; urgent: boolean; outside: number; call: number }
): { value: PaneSubject; label: string; icon: IconSlot; count?: number; warn?: boolean }[] {
	return [
		{ value: 'game', label: t('room.pane.game'), icon: 'script' },
		...(watching
			? []
			: [
					{
						value: 'players' as const,
						label: t('room.players.title'),
						icon: 'players' as const,
						count: waiting.unread + waiting.outside + waiting.call,
						warn: waiting.urgent || waiting.call > 0
					}
				]),
		{ value: 'more', label: t('room.pane.more'), icon: 'more', count: answers, warn: true }
	];
}

/** The phone's bar: the board first, then the subjects (PaneScreen). */
export type PaneTab = PaneSubject | 'board';

/** Seats turns the board to arranging, and Theme and Session are for a moment, so they stay in. */
export const sidePane = new PaneChoice<PaneSubject, PaneView>(PANE_VIEWS, {
	key: inAppFrame() ? undefined : 'storyteller',
	stay: ['seats', 'theme', 'session']
});

/**
 * Turns the pane for whoever opens a game at one view (the Features page's demo). A board turns
 * its own pane to the day or night as it starts, so what is asked for before then waits for it.
 */
class PaneRequest {
	#up: string | undefined;
	#waiting: { gameId: string; turn: () => void } | undefined;

	/** Runs `turn` now, or once the game's board has started. */
	ask(gameId: string, turn: () => void): void {
		this.#waiting = undefined;
		if (this.#up === gameId) turn();
		else this.#waiting = { gameId, turn };
	}

	/**
	 * Turns to what was asked for before the board's pane draws, and says whether anything was:
	 * tabs turned once they are up keep the panel they first drew.
	 */
	turnFirst(gameId: string): boolean {
		if (this.#waiting?.gameId !== gameId) return false;
		this.#waiting.turn();
		return true;
	}

	/** The game's board has started and turned its pane; returns what to call as it goes. */
	started(gameId: string): () => void {
		this.#up = gameId;
		const waiting = this.#waiting;
		this.#waiting = undefined;
		if (waiting?.gameId === gameId) waiting.turn();
		return () => {
			if (this.#up === gameId) this.#up = undefined;
		};
	}
}

export const paneRequest = new PaneRequest();
