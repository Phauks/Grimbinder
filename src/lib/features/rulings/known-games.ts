/**
 * The games someone can say they know (Trevor, 2026-12-25: "ppl should denote what games they are
 * comfortable getting questions for"): those a Storyteller runs, by the id every account knows. A
 * game the app runs itself has nobody to ask how to rule.
 */
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { currentGameId, movedItem } from '#lib/core/data/ruleset/moved-games.ts';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { gameHostBy } from '#lib/features/modes/game-host.ts';
import { gameHere, itemOfGame } from '#lib/features/workshop/game-item.ts';
import { gameName } from '#lib/features/workshop/workshop-names.ts';

/** A game's id for a question about it; none for one that isn't on the Workshop. */
export const knownGameId = (game: string): string | undefined => itemOfGame(currentGameId(game));

const hasStoryteller = ({ id, byApp }: WorkshopItem): boolean =>
	!byApp && !movedItem(id)?.byApp && gameHostBy(gameHere(id)) !== 'app';

/**
 * The game that comes with the app, then the Workshop's by name. One already `chosen` stays, also while the
 * Workshop can't be read or after it left, so it can be taken off again.
 */
export function knownGameOptions(
	chosen: readonly string[],
	workshop: readonly WorkshopItem[]
): { value: string; label: string }[] {
	const listed = workshop.filter(hasStoryteller).map(({ id }) => id);
	const rest = [...new Set([...listed, ...chosen])].filter((id) => id !== FIRST_GAME.item);
	const named = (id: string) => ({ value: id, label: gameName(id, workshop) });
	return [
		named(FIRST_GAME.item),
		...rest.map(named).sort((a, b) => a.label.localeCompare(b.label))
	];
}
