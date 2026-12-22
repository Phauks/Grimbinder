/** Why a secret word game's Create game is off, in words. */
import { t } from '#lib/i18n/locale.svelte.ts';

export type SetupProblemKind =
	'players' | 'names' | 'words' | 'list' | 'grid' | 'roles' | 'pair' | 'clock';

/** The game's own numbers and words that a problem names. */
interface TableWords {
	least?: number;
	most?: number;
	/** How many words its word grid shows. */
	grid?: number;
	/** The role that must outnumber the rest, as many. */
	rest?: string;
}

/** The words for a problem of `game`'s setup. */
export function problemText(
	problem: SetupProblemKind | undefined,
	game: string,
	{ least = 3, most = 20, grid = 0, rest = '' }: TableWords = {}
): string | undefined {
	switch (problem) {
		case undefined:
			return undefined;
		case 'players':
			return t('word-games.problem.players', { game, least, most });
		case 'grid':
			return t('word-games.problem.grid', { count: grid });
		case 'roles':
			return t('word-games.problem.roles', { many: rest });
		default:
			return t(`word-games.problem.${problem}`);
	}
}
