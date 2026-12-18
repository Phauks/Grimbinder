/** Why a secret word game's Create game is off, in words. */
import { t } from '#lib/i18n/locale.svelte.ts';

export type SetupProblemKind =
	'players' | 'names' | 'words' | 'list' | 'grid' | 'roles' | 'pair' | 'clock';

/** The words for a problem; `table` is the game's smallest and largest table. */
export function problemText(
	problem: SetupProblemKind | undefined,
	game: string,
	table: { least?: number; most?: number } = {}
): string | undefined {
	if (!problem) return undefined;
	const { least = 3, most = 20 } = table;
	return problem === 'players'
		? t('word-games.problem.players', { game, least, most })
		: t(`word-games.problem.${problem}`);
}
