import { describe, expect, it } from 'vitest';
import {
	INFO_TOKEN_GROUPS,
	MAX_ASKED_CHARACTERS,
	STANDARD_INFO_TOKENS,
	infoTokenOf
} from './info-tokens.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

const byId = (id: string) => STANDARD_INFO_TOKENS.find((t) => t.id === id);

describe('info tokens', () => {
	it('has unique ids, with "This is the Beast" among them', () => {
		expect(new Set(STANDARD_INFO_TOKENS.map((t) => t.id)).size).toBe(STANDARD_INFO_TOKENS.length);
		expect(STANDARD_INFO_TOKENS.map((t) => t.text)).toContain('This is the Beast');
	});

	it('lists the shared cards as Questions, Actions and Info, by what each does', () => {
		// Trevor (2026-12-16): "separate info tokens from standard and enhanced to questions,
		// actions, info".
		expect(INFO_TOKEN_GROUPS).toEqual(['questions', 'actions', 'info']);
		const shared = STANDARD_INFO_TOKENS.filter((t) => !t.characterId);
		const texts = (group: string) => shared.filter((t) => t.group === group).map((t) => t.text);
		// The table's questions and actions are a set now (Trevor, 2026-12-18), so the game's own
		// cards are the ones its rules name.
		expect(texts('questions')).toEqual([]);
		expect(texts('actions')).toEqual([]);
		expect(texts('info')).toEqual([
			'This is the Beast',
			'These are your Henchmen',
			'These characters are not in play',
			'You are',
			'This player is',
			'This character selected you',
			'Your number is',
			'Yes/No',
			'This character is in play'
		]);
	});

	it("lists a card only one character shows as the game's own, in no other game", () => {
		// Trevor (2026-11-05): "sleep with the harlot is a character specific info token".
		expect(infoTokenOf('game:bluffing-as', MAIN_GAME)).toMatchObject({
			text: 'You are bluffing as',
			characterIds: ['stagemanager']
		});
		expect(infoTokenOf('game:late-call', MAIN_GAME)).toMatchObject({
			characterIds: ['latecaller']
		});
		expect(infoTokenOf('game:bluffing-as', WEREWOLF)).toBeUndefined();
		expect(infoTokenOf('bluffing-as', MAIN_GAME)).toBeUndefined();
	});

	it('asks for exactly the three bluffs with "not in play", and one character with "You are"', () => {
		expect(byId('not-in-play')?.asks).toEqual({ characters: 3, exactly: true, notInPlay: true });
		expect(byId('you-are')?.asks).toEqual({ characters: 1 });
	});

	it('shows one character with "This character is in play"', () => {
		// Trevor (2026-11-19) picked a card over the character's token alone.
		expect(byId('in-play')).toMatchObject({
			text: 'This character is in play',
			asks: { characters: 1 },
			group: 'info'
		});
		expect(byId('in-play')?.characterId).toBeUndefined();
	});

	it('lets "This player is" name several characters', () => {
		expect(byId('this-player-is')?.asks?.characters).toBeGreaterThanOrEqual(2);
	});

	it('asks for a number with "Your number is" and an answer with Yes/No, shown alone', () => {
		expect(byId('number')?.asks?.value).toEqual({ kind: 'number', min: 0 });
		expect(byId('yes-no')?.asks?.value).toEqual({ kind: 'choices', options: ['Yes', 'No'] });
		expect(byId('yes-no')?.answerOnly).toBe(true);
	});

	it('asks nothing of the cards the Storyteller only points with', () => {
		expect(byId('this-is-the-demon')?.asks).toBeUndefined();
		expect(byId('these-are-your-minions')?.asks).toBeUndefined();
	});

	it('never asks for more characters than a card may hold', () => {
		for (const token of STANDARD_INFO_TOKENS)
			expect(token.asks?.characters ?? 0).toBeLessThanOrEqual(MAX_ASKED_CHARACTERS);
	});
});
