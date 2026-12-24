import { boardGames } from '#lib/features/modes/board-games.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { registerSettingsSections } from '../registry.ts';
import GameSection from './GameSection.svelte';

/** A game's own Settings tab, by the game's id. */
export const gameSectionId = (game: string): string => `game-${game}`;

/**
 * A Settings tab for each game (Trevor picked A, 2026-12-18: "allow games to get their own
 * settings tab"), after Hosting, in the games' own order, the Library's games last. A game's
 * name is its own, so the tab is named as the game writes it.
 */
export function registerGameSections(order: number): void {
	registerSettingsSections(() =>
		boardGames().map((ruleset, index) => ({
			id: gameSectionId(ruleset.id),
			label: ruleset.name,
			icon: 'grimoire',
			component: GameSection,
			props: { game: ruleset.id },
			group: 'games',
			reset: () => preferences.resetGame(ruleset.id),
			order: order + index / 100
		}))
	);
}
