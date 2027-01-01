/** How a game ended, in words: End game's choices and the recap. */
/* eslint-disable grim/names-as-badges -- a Select option's accessible name and the saved recap's text; End game shows the badge */
import type { CharacterLookup } from '#lib/core/model/index.ts';
import { gameRuleset, nightKillerLabel } from '#lib/features/reference/game-words.svelte.ts';
import { endReasonCharacter, type EndReason } from '#lib/core/rules/game-end/saved-end-reason.ts';

const LABELS = { 'two-alive': '2 alive', other: 'Other' } as const;

/** The usual ends the game has: its night killers executed, and a win by few players left. */
export function usualEnds(): EndReason[] {
	const wins = gameRuleset().alignments.flatMap((a) => a.win);
	return [
		...(wins.some((w) => 'eliminatedTag' in w) ? (['demon-dead'] as const) : []),
		...(wins.some((w) => 'aliveAtMost' in w) ? (['two-alive'] as const) : [])
	];
}

export function endReasonLabel(reason: EndReason, characters: CharacterLookup): string {
	const id = endReasonCharacter(reason);
	if (id) return characters.get(id)?.name ?? id;
	// "Demon execution", or the game's own killers: "Werewolf execution".
	if (reason === 'demon-dead') return `${nightKillerLabel()} execution`;
	return LABELS[reason as keyof typeof LABELS];
}
