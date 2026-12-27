/**
 * One of the main game's rule characters as the special rule file one would write for it: the file
 * guide's example of a rule with a token (M103).
 */
import { gameCharacterEntries } from '#lib/core/data/game-characters.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { GameData } from '#lib/core/data/game-data.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import { tokenOf } from '#lib/core/model/game-rule.ts';
import { currentGame } from './games.ts';
import { GAME_MODE_REVISION } from './guide-fields.ts';

const EXAMPLE = 'luckyhorseshoe' as CharacterId;

export function ruleExample(data: GameData): Record<string, unknown> | undefined {
	const character = data.byId.get(EXAMPLE);
	if (!character) return undefined;
	// Its rules as its game's file has them, so a rule given by name there stays a name.
	const rules = gameCharacterEntries(MAIN_GAME.id).get(EXAMPLE)?.rules;
	return {
		revision: GAME_MODE_REVISION,
		kind: 'special-rule',
		id: 'lucky-horseshoe',
		name: character.name,
		games: [currentGame(MAIN_GAME)],
		sources: [{ title: 'Our group’s house rules', url: 'https://example.com/house-rules' }],
		setup: {},
		group: character.type,
		token: tokenOf(character),
		...(rules === undefined ? {} : { rules })
	};
}
