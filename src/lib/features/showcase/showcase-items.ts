import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { foldForSearch } from '#lib/core/text/fold.ts';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { FrameTarget } from '#lib/features/shell/app-frame.ts';
import type { PaneView } from '#lib/features/room/side-pane.svelte.ts';
import { GAME_FEATURES } from './game-features.ts';
import { OTHER_FEATURES } from './other-features.ts';

/**
 * The Features page's list (plan M95, Trevor 2026-12-16: "one page people can go to to see all
 * the features"): each row opens a place in the real app beside it, a view of the demo game
 * or a page of the menu, so the page never shows anything the app doesn't. In eight groups
 * since M169 (Trevor, 2026-12-23, picked A).
 */
export type ShowcaseTarget =
	| { demo: 'day' | 'over' | 'towns'; view: PaneView | 'board' }
	| Extract<FrameTarget, { page: unknown }>;

export interface ShowcaseItem {
	id: string;
	icon: IconSlot;
	title: MessageKey;
	line: MessageKey;
	target: ShowcaseTarget;
	/**
	 * Where on that screen the feature is, as a CSS selector: ringed in gold. A view of the
	 * game's pane rings its tab without one (`spotOf`).
	 */
	spot?: string;
}

export interface ShowcaseGroup {
	id: string;
	icon: IconSlot;
	/** One word, for the rail. */
	label: MessageKey;
	/** Its full name, for the phone's drop-down and a search result. */
	title: MessageKey;
	items: readonly ShowcaseItem[];
}

export const SHOWCASE_GROUPS: readonly ShowcaseGroup[] = [...GAME_FEATURES, ...OTHER_FEATURES];

/** The Features page with one feature open. */
export const featureHref = (id: string): ResolvedPathname =>
	`${resolve('/features')}#${id}` as ResolvedPathname;

/** What to ring for a row: its own spot, or the tab of the pane view it opens. */
export function spotOf({ spot, target }: ShowcaseItem): string | undefined {
	if (spot) return spot;
	if ('page' in target || target.view === 'board') return undefined;
	return `[role="tab"][data-value="${target.view}"]`;
}

/** The rows whose name or words hold every word typed, names first; ignores case and accents. */
export function searchShowcase(
	query: string,
	say: (key: MessageKey) => string
): readonly ShowcaseItem[] {
	const words = foldForSearch(query).split(/\s+/).filter(Boolean);
	if (words.length === 0) return [];
	const holds = (text: string) => words.every((word) => text.includes(word));
	const all = SHOWCASE_GROUPS.flatMap((g) => g.items);
	const named = all.filter((i) => holds(foldForSearch(say(i.title))));
	const told = all.filter(
		(i) => !named.includes(i) && holds(foldForSearch(`${say(i.title)} ${say(i.line)}`))
	);
	return [...named, ...told];
}
