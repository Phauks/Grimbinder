/**
 * Where each game played without a board opens, and how one still going is ended from Last
 * game's ⋯ (Delete game), for `table-plays.ts`. Each game's store loads only when it is ended
 * here, so Home doesn't load every game.
 */
import { resolve } from '$app/paths';
import { tableGame } from './table-games.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { TablePlay } from './table-plays.ts';

/** The game's own screen. */
export function tablePlayHref(game: string): string | undefined {
	switch (game) {
		case 'imposter':
			return resolve('/imposter');
		case 'spyfall':
			return resolve('/spyfall');
		case 'insider':
			return resolve('/insider');
		case 'werewords':
			return resolve('/werewords');
		case 'undercover':
			return resolve('/undercover');
		case 'fake-artist':
			return resolve('/fake-artist');
		case 'one-night':
			return resolve('/one-night');
		case 'cheese-thief':
			return resolve('/cheese-thief');
		case 'secret-hitler':
			return resolve('/secret-hitler');
		case 'avalon':
			return resolve('/avalon');
		default:
			return undefined;
	}
}

/** The game's name, and its players, as Join game's row for it says them. */
export function tablePlayCard(play: TablePlay): { name: string | undefined; line: string } {
	return {
		name: tableGame(play.game)?.name,
		line: t('common.players', { count: play.players })
	};
}

/** Ends the game on this device, as its own screen's New game would clear it. */
export async function endTablePlay(game: string): Promise<void> {
	switch (game) {
		case 'imposter':
			return (await import('#lib/features/word-games/imposter-game.svelte.ts')).imposter.set(
				undefined
			);
		case 'spyfall':
			return (await import('#lib/features/word-games/spyfall-game.svelte.ts')).spyfall.set(
				undefined
			);
		case 'insider':
			return (await import('#lib/features/word-games/insider-game.svelte.ts')).insider.set(
				undefined
			);
		case 'werewords':
			return (await import('#lib/features/word-games/werewords-game.svelte.ts')).werewords.set(
				undefined
			);
		case 'undercover':
			return (await import('#lib/features/word-games/undercover-game.svelte.ts')).undercover.set(
				undefined
			);
		case 'fake-artist':
			return (await import('#lib/features/word-games/fake-artist-game.svelte.ts')).fakeArtist.set(
				undefined
			);
		case 'one-night':
			return (await import('#lib/features/one-night/one-night-game.svelte.ts')).oneNight.set(
				undefined
			);
		case 'cheese-thief':
			return (await import('#lib/features/one-night/cheese-game.svelte.ts')).cheeseThief.set(
				undefined
			);
		default:
			return (await import('#lib/features/elections/shared-election.svelte.ts'))
				.sharedElection(game)
				.clear();
	}
}
