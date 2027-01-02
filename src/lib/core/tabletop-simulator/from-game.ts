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

/** The pictures' links: the back of every card, each character's card and its tokens. */
export interface TablePictures {
	back: string;
	face: (character: Character) => string;
	/** A reminder token with these words on it. */
	reminder: (character: Character, words: string) => string;
}

/** How many of a character's card the biggest table needs. */
export function characterCopies(file: GameFile, character: Character): number {
	if (!isBagDuplicate(character)) return 1;
	return Math.max(1, typeSpan(gameFileRuleset(file).setup, character.type)?.most ?? 1);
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

/**
 * The game's characters as they are read at its table, with type words such as {demon_one}
 * filled in: what each card and token shows.
 */
export function tableCharacters(file: GameFile): Character[] {
	const ruleset = gameFileRuleset(file);
	const types = ruleset.types.map((type) => type.id);
	const say = (text: string) => inTypeWords(text, ruleset);
	return (file.characters ?? []).flatMap((entry) => {
		const character = parseCharacter(entry, 'characters', new Issues(), {
			scriptFields: true,
			types
		});
		if (!character) return [];
		return {
			...character,
			ability: say(character.ability),
			reminders: character.reminders.map((reminder) => say(reminder))
		};
	});
}

/** What the game says beside its cards: its rules, who is dealt, who wakes when, every character. */
export function gameNotes(file: GameFile, words: TableWords): { title: string; body: string }[] {
	const ruleset = gameFileRuleset(file);
	const characters = tableCharacters(file);
	const byId = new Map<string, Character>(characters.map((c) => [c.id, c]));
	const inOrder = (order: readonly string[] | undefined) =>
		(order ?? [])
			.flatMap((id) => byId.get(id)?.name ?? [])
			.map((name, i) => `${i + 1}. ${name}`)
			.join('\n');
	return [
		{ title: words.about, body: inTypeWords(file.about ?? '', ruleset) },
		{ title: words.players, body: countLines(ruleset, words).join('\n') },
		{ title: words.firstNight, body: inOrder(ruleset.nightSheet?.firstNight) },
		{ title: words.otherNights, body: inOrder(ruleset.nightSheet?.otherNight) },
		{ title: words.roles, body: characters.map((c) => `${c.name}: ${c.ability}`).join('\n\n') }
	].filter((note) => note.body);
}

export function tableFromGame(
	file: GameFile,
	pictures: TablePictures,
	words: TableWords
): TableGame {
	return {
		name: file.name,
		back: pictures.back,
		characters: tableCharacters(file).map((character) => ({
			name: character.name,
			ability: character.ability,
			face: pictures.face(character),
			reminders: character.reminders.map((name) => ({
				name,
				picture: pictures.reminder(character, name)
			})),
			copies: characterCopies(file, character)
		})),
		notes: gameNotes(file, words)
	};
}
