import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/**
 * The Storyteller's pane beside the board (plan M86; the grim as the home screen, Trevor
 * 2026-11-16: "make the grim the home screen"). Where the screen is wide it is always shown, so
 * the board never changes size; on a phone it covers the board, its subject picked from the bar
 * along the bottom (Trevor, 2026-12-17, "B Bottom tabs").
 *
 * Three subjects, each with its own views (Trevor, 2026-11-18: "i like nav with sub-nav"; "only
 * game, players, and more"): the pane is also where the board's ⋯ menu went, so the
 * Soundboard and the session's start and end are views of More, with Theme, the board's looks
 * beside the board itself (Trevor, 2026-11-18). History is Game's last view (Trevor,
 * 2026-11-19), so More fits a phone without its own ⋯.
 */
export const PANE_VIEWS = {
	game: ['day', 'night', 'bluffs', 'history'],
	players: ['players', 'chat', 'notes'],
	more: ['seats', 'sounds', 'theme', 'session']
} as const;

export type PaneSubject = keyof typeof PANE_VIEWS;
export type PaneView = (typeof PANE_VIEWS)[PaneSubject][number];

/** The subject a view belongs to. */
export function subjectOf(view: PaneView): PaneSubject {
	for (const subject of Object.keys(PANE_VIEWS) as PaneSubject[])
		if ((PANE_VIEWS[subject] as readonly PaneView[]).includes(view)) return subject;
	return 'game';
}

/**
 * The pane's subjects, as its rail beside the board and its bar on a phone (PaneScreen) name
 * them. A spectator has no Players. Players counts what waits from them.
 */
export function paneSubjects(
	watching: boolean,
	waiting: { unread: number; urgent: boolean }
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
						count: waiting.unread,
						warn: waiting.urgent
					}
				]),
		{ value: 'more', label: t('room.pane.more'), icon: 'more' }
	];
}

/** The phone's bar: the board first, then the subjects (PaneScreen). */
export type PaneTab = PaneSubject | 'board';

class SidePane {
	/** On a phone the pane is over the board; beside the board it is always shown. */
	open = $state(false);
	subject = $state<PaneSubject>('game');
	/** Each subject keeps the view last chosen in it. */
	views = $state<{ [S in PaneSubject]: PaneView }>({
		game: 'day',
		players: 'players',
		more: 'seats'
	});
	/** The pane is beside the board, so always shown (BoardPane sets it). */
	beside = $state(false);

	/** The view now chosen, in the chosen subject. */
	get view(): PaneView {
		return this.views[this.subject];
	}

	/** Turns to a view without opening the pane on a phone. */
	turnTo(view: PaneView): void {
		const subject = subjectOf(view);
		this.views[subject] = view;
		this.subject = subject;
	}

	/** Whether the view shows now: beside the board, or open over the board on a phone. */
	shows(view: PaneView): boolean {
		return this.view === view && (this.beside || this.open);
	}

	show(view: PaneView): void {
		this.turnTo(view);
		this.open = true;
	}

	/** Back to the board: the phone's pane over the board closes; beside the board nothing changes. */
	hide(): void {
		this.open = false;
	}

	/** The phone bar's chosen tab: the board, or the subject shown over it. */
	get tab(): PaneTab {
		return this.open ? this.subject : 'board';
	}

	choose(tab: PaneTab): void {
		if (tab === 'board') this.hide();
		else {
			this.subject = tab;
			this.open = true;
		}
	}
}

export const sidePane = new SidePane();
