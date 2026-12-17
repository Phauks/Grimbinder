/** Why a secret word game's Create game is off, in words. */
import { t } from '#lib/i18n/locale.svelte.ts';

export type SetupProblemKind = 'players' | 'names' | 'words' | 'list' | 'grid' | 'roles' | 'pair';

/** The words for a problem; `most` is the game's largest table. */
export function problemText(
	problem: SetupProblemKind | undefined,
	game: string,
	most = 20
): string | undefined {
	if (!problem) return undefined;
	return problem === 'players'
		? t('word-games.problem.players', { game, most })
		: t(`word-games.problem.${problem}`);
}
