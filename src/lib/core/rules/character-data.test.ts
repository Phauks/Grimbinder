/**
 * The Data view gathers each character's pieces from every file that holds one. Rules cited:
 * - Barkeep (first night only, two reminders)
 * - Peeping Tom (has jinxes)
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { characterData, characterDataFile, CHARACTER_DATA_PARTS } from './character-data.ts';

const data = testGameData();
const piece = (id: string, part: string) =>
	characterData(data, id)!.sources.find((s) => s.part === part)!;

describe('characterData', () => {
	it('has every piece for every character of the main game, each naming its file', () => {
		for (const character of data.characters) {
			const found = characterData(data, character.id)!;
			expect(found.sources.map((s) => s.part)).toEqual([...CHARACTER_DATA_PARTS]);
			expect(found.sources.every((s) => s.file.length > 0)).toBe(true);
		}
	});

	it('has nothing for a character the game does not have', () => {
		expect(characterData(data, 'not-a-character')).toBeUndefined();
	});

	it('shows the rules and the character as the game’s file has them', () => {
		const rules = piece('barkeep', 'rules');
		const file = JSON.parse(readFileSync(rules.file, 'utf8')) as {
			characters: { id: string; ability: string; rules: { deathCause: unknown } }[];
		};
		const written = file.characters.find((c) => c.id === 'barkeep')!;
		expect(rules.data).toMatchObject({ deathCause: written.rules.deathCause });
		expect(piece('barkeep', 'character').data).toMatchObject({
			id: 'barkeep',
			ability: written.ability
		});
	});

	it('places the character on each night, or null on a night it does not wake', () => {
		const sheet = piece('barkeep', 'nightSheet').data as Record<string, number | null>;
		expect(sheet.firstNight).toBe(data.nightSheet.firstNight.indexOf('barkeep') + 1);
		expect(sheet.otherNight).toBeNull();
	});

	it('lists the jinxes that name the character', () => {
		const jinxes = piece('peepingtom', 'jinxes').data as { characters: string[] }[];
		expect(jinxes.length).toBeGreaterThan(0);
		expect(jinxes.every((j) => j.characters.includes('peepingtom'))).toBe(true);
		expect(piece('barkeep', 'jinxes').data).toEqual([]);
	});

	it('names the icon file', () => {
		expect(piece('barkeep', 'icons').data).toMatchObject({
			image: '/data/icons/emoji/beer-mug.svg'
		});
	});
});

describe('characterDataFile', () => {
	it('is one JSON object with each piece under its name and file', () => {
		const file = characterDataFile(characterData(data, 'barkeep')!);
		expect(Object.keys(file)).toEqual(['id', ...CHARACTER_DATA_PARTS]);
		expect(file.rules).toMatchObject({
			file: 'src/lib/core/data/games/last-orders.game.json'
		});
		expect(JSON.parse(JSON.stringify(file))).toEqual(file);
	});
});
