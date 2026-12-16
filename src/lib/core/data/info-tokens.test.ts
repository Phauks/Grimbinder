import { describe, expect, it } from 'vitest';
import { INFO_TOKEN_GROUPS, MAX_ASKED_CHARACTERS, STANDARD_INFO_TOKENS } from './info-tokens.ts';

const byId = (id: string) => STANDARD_INFO_TOKENS.find((t) => t.id === id);

describe('info tokens', () => {
	it('has unique ids, with "This is the Demon" among them', () => {
		expect(new Set(STANDARD_INFO_TOKENS.map((t) => t.id)).size).toBe(STANDARD_INFO_TOKENS.length);
		// Wiki Glossary: "This is the Demon" is the named example of an info token.
		expect(STANDARD_INFO_TOKENS.map((t) => t.text)).toContain('This is the Demon');
	});

	it('lists the shared cards as Questions, Actions and Info, by what each does', () => {
		// Trevor (2026-12-16): "separate info tokens from standard and enhanced to questions,
		// actions, info".
		expect(INFO_TOKEN_GROUPS).toEqual(['questions', 'actions', 'info']);
		const shared = STANDARD_INFO_TOKENS.filter((t) => !t.characterId);
		const texts = (group: string) => shared.filter((t) => t.group === group).map((t) => t.text);
		expect(texts('questions')).toEqual([
			'Did you nominate today?',
			'Did you vote today?',
			'What are you bluffing?',
			'Use your ability?',
			'Are you sure?'
		]);
		expect(texts('actions')).toEqual([
			'Select a player',
			'Select a character',
			'Please choose again'
		]);
		expect(texts('info')).toEqual([
			'This is the Demon',
			'These are your Minions',
			'These characters are not in play',
			'You are',
			'This player is',
			'This character selected you',
			'Your number is',
			'Yes/No',
			'True/False',
			'This character is in play'
		]);
	});

	it("lists the Harlot's question as the Harlot's own card", () => {
		// Trevor (2026-11-05): "sleep with the harlot is a character specific info token".
		const harlot = STANDARD_INFO_TOKENS.find((t) => t.id === 'sleep-with-harlot');
		expect(harlot).toMatchObject({ text: 'Sleep with the Harlot?', characterId: 'harlot' });
	});

	it('lists "You are mad as" as the Cerenovus\'s own card', () => {
		// Trevor (2026-11-05): "you are mad as could be cerenovus only, unless there are multiple
		// characters you could be who use that". No other rules file offers it.
		const madAs = STANDARD_INFO_TOKENS.find((t) => t.id === 'mad-as');
		expect(madAs).toMatchObject({ text: 'You are mad as', characterId: 'cerenovus' });
	});

	it('asks for exactly the three bluffs with "not in play", and one character with "You are"', () => {
		// https://wiki.bloodontheclocktower.com/Glossary: the Demon is shown 3 not-in-play good
		// characters; https://wiki.bloodontheclocktower.com/Snitch: each Minion learns 3 too.
		expect(byId('not-in-play')?.asks).toEqual({ characters: 3, exactly: true, notInPlay: true });
		expect(byId('you-are')?.asks).toEqual({ characters: 1 });
	});

	it('shows one character with "This character is in play", for the Damsel and the Widow', () => {
		// https://wiki.bloodontheclocktower.com/Damsel: "All Minions know a Damsel is in play."
		// Trevor (2026-11-19) picked a card over the Damsel's token alone.
		expect(byId('in-play')).toMatchObject({
			text: 'This character is in play',
			asks: { characters: 1 },
			group: 'info'
		});
		expect(byId('in-play')?.characterId).toBeUndefined();
	});

	it('lets "This player is" name several characters, e.g. for the Dreamer', () => {
		// https://wiki.bloodontheclocktower.com/Dreamer: the player learns one good and one evil character.
		expect(byId('this-player-is')?.asks?.characters).toBeGreaterThanOrEqual(2);
	});

	it('asks for a number with "Your number is" and an answer with Yes/No, shown alone', () => {
		expect(byId('number')?.asks?.value).toEqual({ kind: 'number', min: 0 });
		expect(byId('yes-no')?.asks?.value).toEqual({ kind: 'choices', options: ['Yes', 'No'] });
		expect(byId('yes-no')?.answerOnly).toBe(true);
		expect(byId('true-false')?.asks?.value).toEqual({
			kind: 'choices',
			options: ['True', 'False']
		});
		expect(byId('true-false')?.answerOnly).toBe(true);
	});

	it('asks nothing of the cards the Storyteller only points with', () => {
		expect(byId('this-is-the-demon')?.asks).toBeUndefined();
		expect(byId('did-you-vote')?.asks).toBeUndefined();
	});

	it('never asks for more characters than a card may hold', () => {
		for (const token of STANDARD_INFO_TOKENS)
			expect(token.asks?.characters ?? 0).toBeLessThanOrEqual(MAX_ASKED_CHARACTERS);
	});
});
