/** Why a secret word game's Create game is off, in words. */
import { t } from '#lib/i18n/locale.svelte.ts';

export type SetupProblemKind = 'players' | 'names' | 'words' | 'list' | 'grid' | 'roles' | 'pair';

export function problemText(
	problem: SetupProblemKind | undefined,
	game: string
): string | undefined {
	if (!problem) return undefined;
	return problem === 'players'
		? t('word-games.problem.players', { game })
		: t(`word-games.problem.${problem}`);
}
