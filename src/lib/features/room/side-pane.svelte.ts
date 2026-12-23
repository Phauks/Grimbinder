import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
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
	players: ['players', 'chat', 'call', 'notes'],
	more: ['rulings', 'seats', 'sounds', 'theme', 'session']
} as const;

export type PaneSubject = keyof typeof PANE_VIEWS;
export type PaneView = (typeof PANE_VIEWS)[PaneSubject][number];

/**
 * The pane's subjects, as a phone's bar (PaneScreen) names them and the rail groups its views.
 * A spectator has no Players. Players counts what waits from them, and a call that needs a look.
 */
export function paneSubjects(
	watching: boolean,
	waiting: { unread: number; urgent: boolean; call: number },
	/** Answers to the Storyteller's question about a ruling, not looked at yet. */
	answers = 0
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
						count: waiting.unread + waiting.call,
						warn: waiting.urgent || waiting.call > 0
					}
				]),
		{ value: 'more', label: t('room.pane.more'), icon: 'more', count: answers, warn: true }
	];
}

/** The phone's bar: the board first, then the subjects (PaneScreen). */
export type PaneTab = PaneSubject | 'board';

export const sidePane = new PaneChoice<PaneSubject, PaneView>(PANE_VIEWS);
