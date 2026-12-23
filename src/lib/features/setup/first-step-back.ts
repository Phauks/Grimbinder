import { goto } from '$app/navigation';
import type { GameId } from '#lib/core/model/index.ts';
import { backToNewGame, startedInRoom } from '#lib/features/modes/new-game-draft.ts';
import type { townsAround } from '#lib/features/modes/town-setup.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * What Back opens from the first step of a game that hasn't begun: the town before, or where the
 * game was chosen, New game or the Room. `leave` saves the game and says its player count.
 */
export function firstStepBack(
	gameId: GameId,
	towns: ReturnType<typeof townsAround>,
	leave: () => Promise<number>
): { label: string; open: () => void } {
	const before = towns?.before;
	if (before)
		return {
			label: before.label,
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- townStep resolves it
			open: () => void goto(before.href, { replaceState: true })
		};
	return {
		label: startedInRoom(gameId) ? t('room.lobby.title') : t('setup.newGame'),
		open: () => void leave().then((players) => backToNewGame(gameId, players))
	};
}
