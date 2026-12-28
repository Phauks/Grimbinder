/**
 * Whether a character's rules change how a game is won (New game's Win Conditions, M103): it ends
 * the game its own way (`ends`), flips the winner (`invertWinner`), joins or always wins with a
 * team (`joinsWinner`, `alwaysWinsWith`), wins on its own (`winsAlone`), decides the winner itself (`contest`) or leaves it to
 * the Storyteller (`decidedByStoryteller`); or it links players into a team of their own
 * (`linkedDeath.ownTeam`). Rules that only keep the game going (`holds`,
 * `aliveWhileDead`) don't: the teams still win the usual way.
 */
import type { GameEndRules } from '#lib/core/data/parts/game-end.ts';
import type { LinkedDeath } from '#lib/core/data/parts/linked-death.ts';

export function changesWin(rules: GameEndRules | undefined, link?: LinkedDeath): boolean {
	if (link?.ownTeam) return true;
	if (!rules) return false;
	return (
		(rules.ends?.length ?? 0) > 0 ||
		!!rules.invertWinner ||
		!!rules.joinsWinner ||
		!!rules.alwaysWinsWith ||
		!!rules.winsAlone ||
		!!rules.contest ||
		!!rules.decidedByStoryteller
	);
}
