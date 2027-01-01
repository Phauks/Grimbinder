/**
 * What a question may be answered with (Trevor, 2026-12-31, picked "Six tiles"). A question
 * carries only the answers to choose from, or none for words, so a kind is how the Storyteller
 * fills them in: never by typing out the seats or the script.
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { MAX_PICKS } from '#lib/core/protocol/rulings/rulings-protocol.ts';
import { isRuleCharacter } from '#lib/core/rules/setup/bag-plan.ts';
import { trueCharacterMarks } from '#lib/features/grimoire/seats/true-character-marks.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

export type AnswerKind = 'yes-no' | 'text' | 'number' | 'player' | 'character' | 'list';

export const ANSWER_KINDS: readonly { kind: AnswerKind; name: PlainMessageKey; icon: IconSlot }[] =
	[
		{ kind: 'yes-no', name: 'rulings.kind.yesNo', icon: 'check' },
		{ kind: 'text', name: 'rulings.kind.text', icon: 'asksText' },
		{ kind: 'number', name: 'rulings.kind.number', icon: 'asksNumber' },
		{ kind: 'player', name: 'rulings.kind.player', icon: 'players' },
		{ kind: 'character', name: 'rulings.kind.character', icon: 'asksCharacters' },
		{ kind: 'list', name: 'rulings.kind.list', icon: 'asksChoices' }
	];

/** Numbers go up to this, or to how many players there are when that is more. */
const NUMBERS_TO = 10;

/** Seats by number, never by name, with who sits there only when the board goes too. */
function seatPicks(game: Game, characters: CharacterLookup, withBoard: boolean): string[] {
	return game.seating.map((id, i) => {
		const seat = t('rulings.seat', { number: i + 1 });
		const held = game.seats[id];
		const token = held.characterId === undefined ? undefined : characters.get(held.characterId);
		const character = trueCharacterMarks(held, characters)[0]?.character ?? token;
		if (!withBoard || !character) return seat;
		// eslint-disable-next-line grim/names-as-badges -- sent as words, to devices without the script
		return t('rulings.seatWith', { seat, character: character.name });
	});
}

/** The script's characters by name, without those that are rules of the game. */
function characterPicks({ script }: Game, characters: CharacterLookup): string[] {
	const ruleset = rulesetOf(script);
	const ids = script.entries.map((entry): CharacterId =>
		entry.kind === 'custom' ? entry.character.id : entry.id
	);
	const names = ids.flatMap((id) => {
		const character = characters.get(id);
		return character && !isRuleCharacter(character.type, ruleset) ? [character.name] : [];
	});
	return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

/** The answers a question of `kind` goes with; none asks for words. */
export function picksFor(
	kind: AnswerKind,
	{ game, characters }: { game: Game; characters: CharacterLookup },
	{ own, withBoard }: { own: readonly string[]; withBoard: boolean }
): string[] {
	switch (kind) {
		case 'yes-no':
			return [t('rulings.pick.yes'), t('rulings.pick.no')];
		case 'text':
			return [];
		case 'number': {
			const most = Math.max(NUMBERS_TO, game.seating.length);
			return Array.from({ length: most + 1 }, (_, n) => String(n));
		}
		case 'player':
			return seatPicks(game, characters, withBoard);
		case 'character':
			return characterPicks(game, characters);
		case 'list':
			return [...own];
	}
}

/** Whether there are enough answers of a kind to choose between, and not too many to send. */
export const canAsk = (picks: readonly string[]): boolean =>
	picks.length > 1 && picks.length <= MAX_PICKS;
