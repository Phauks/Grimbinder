/**
 * One of our games as a Tabletop Simulator table (`save-file.ts`): a card for each character,
 * as many as the biggest table is dealt of one that can be dealt twice, and notebook tabs with
 * what the game is, who is dealt at each player count, and who wakes in what order. The words
 * are the game's own; the few around them come from the caller, which speaks the person's
 * language.
 */
import { typeSpan, playerCounts, rowAt } from '#lib/core/data/ruleset/deal-counts.ts';
import { inTypeWords } from '#lib/core/data/ruleset/type-text.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { gameFileRuleset } from '#lib/core/modes/games.ts';
import type { GameFile } from '#lib/core/modes/types.ts';
import { isBagDuplicate } from '#lib/core/rules/setup/bag-characters.ts';
import type { Character } from '#lib/core/data/types.ts';
import type { TableGame } from './save-file.ts';

export interface TableWords {
	/** The tabs' titles. */
	about: string;
	players: string;
	firstNight: string;
	otherNights: string;
	roles: string;
	/** "6 players" */
	playerCount: (players: number) => string;
}

/** The pictures' links: the back of every card, and each character's card and token. */
export interface TablePictures {
	back: string;
	of: (character: Character) => { face: string; token: string };
}

function copiesOf(character: Character, ruleset: Ruleset): number {
	if (!isBagDuplicate(character)) return 1;
	return Math.max(1, typeSpan(ruleset.setup, character.type)?.most ?? 1);
}

/** "6 players: 4 Villagers, 2 Werewolves", one line for each number of players. */
function countLines(ruleset: Ruleset, words: TableWords): string[] {
	return playerCounts(ruleset.setup).flatMap((players) => {
		const row = rowAt(ruleset.setup, players);
		if (!row) return [];
		const counts = ruleset.types.flatMap((type) => {
			const n = row[type.id] ?? 0;
			return n ? [`${n} ${n === 1 ? type.one : type.many}`] : [];
		});
		return counts.length ? [`${words.playerCount(players)}: ${counts.join(', ')}`] : [];
	});
}

export function tableFromGame(
	file: GameFile,
	pictures: TablePictures,
	words: TableWords
): TableGame {
	const ruleset = gameFileRuleset(file);
	const types = ruleset.types.map((type) => type.id);
	const characters = (file.characters ?? []).flatMap(
		(entry) =>
			parseCharacter(entry, 'characters', new Issues(), {
				strict: false,
				scriptFields: true,
				types
			}) ?? []
	);
	const byId = new Map<string, Character>(characters.map((c) => [c.id, c]));
	const say = (text: string) => inTypeWords(text, ruleset);
	const inOrder = (order: readonly string[] | undefined) =>
		(order ?? [])
			.flatMap((id) => byId.get(id)?.name ?? [])
			.map((name, i) => `${i + 1}. ${name}`)
			.join('\n');
	const notes = [
		{ title: words.about, body: say(file.about ?? '') },
		{ title: words.players, body: countLines(ruleset, words).join('\n') },
		{ title: words.firstNight, body: inOrder(ruleset.nightSheet?.firstNight) },
		{ title: words.otherNights, body: inOrder(ruleset.nightSheet?.otherNight) },
		{ title: words.roles, body: characters.map((c) => `${c.name}: ${say(c.ability)}`).join('\n\n') }
	];
	return {
		name: file.name,
		back: pictures.back,
		characters: characters.map((character) => ({
			name: character.name,
			ability: say(character.ability),
			...pictures.of(character),
			reminders: character.reminders.map((reminder) => say(reminder)),
			copies: copiesOf(character, ruleset)
		})),
		notes: notes.filter((note) => note.body)
	};
}
