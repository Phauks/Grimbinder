import type { AlignmentRule, Ruleset, WinCondition } from '#lib/core/data/ruleset/types.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

type Game = Pick<Ruleset, 'types' | 'alignments'>;

/** The type another team must kill to win: the one this team needs alive (BotC: the Demon). */
function keptAlive(game: Game, team: AlignmentRule): string | undefined {
	for (const other of game.alignments)
		if (other.id !== team.id)
			for (const win of other.win) if ('eliminatedTag' in win) return win.eliminatedTag;
}

/**
 * One of a team's win conditions as a sentence, in the game's own words for its types: New
 * game's Win Conditions and the Game designer's How it plays both say it this way.
 */
export function winSentence(game: Game, team: AlignmentRule, win: WinCondition): string {
	const typeName = (id: string) => game.types.find((type) => type.id === id)?.one ?? id;
	if ('eliminatedTag' in win)
		return t('modes.howToWin.eliminated', { type: typeName(win.eliminatedTag) });
	if ('aliveAtMost' in win) {
		const kept = keptAlive(game, team);
		return kept
			? t('modes.howToWin.aliveAtMostWith', { count: win.aliveAtMost, type: typeName(kept) })
			: t('modes.howToWin.aliveAtMost', { count: win.aliveAtMost });
	}
	return t('modes.howToWin.matchesOthers');
}

/** All of a team's win conditions, as one line; its characters say how one with none wins. */
export const teamWins = (game: Game, team: AlignmentRule): string =>
	team.winsAlone
		? t('modes.howToWin.winsAlone')
		: team.win.map((win) => winSentence(game, team, win)).join(' ');
