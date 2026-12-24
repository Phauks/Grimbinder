import type { Character } from '#lib/core/data/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game, SeatId } from '#lib/core/model/index.ts';
import type { AbilityState } from '#lib/core/rules/abilities/ability.ts';
import { borrowedAbilitiesOf } from '#lib/core/rules/abilities/borrowed-abilities.ts';
import { madAsOf } from '#lib/core/rules/abilities/mad-as.ts';
import type { Relation } from '#lib/features/characters/MarkedCharacterRows.svelte';

/**
 * Who else a player is tied to, as character rows under their own, as day view shows them
 * (Trevor, 2026-11-06): who they really are, whom they are mad as, and the abilities they
 * have besides their own.
 */
export function relatedCharacters(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup,
	ability: AbilityState | undefined
): { character: Character; relation: Relation; faded?: boolean }[] {
	const rows: { character: Character; relation: Relation; faded?: boolean }[] = [];
	const really =
		ability?.characterId && ability.characterId !== game.seats[seatId]?.characterId
			? characters.get(ability.characterId)
			: undefined;
	if (really) rows.push({ character: really, relation: 'is' });
	for (const m of madAsOf(game, seatId, characters)) {
		const mad = characters.get(m.characterId);
		if (mad) rows.push({ character: mad, relation: 'mad' });
	}
	for (const b of borrowedAbilitiesOf(game, seatId, characters)) {
		const held = characters.get(b.characterId);
		if (held) rows.push({ character: held, relation: 'holds', faded: !b.works });
	}
	return rows;
}
