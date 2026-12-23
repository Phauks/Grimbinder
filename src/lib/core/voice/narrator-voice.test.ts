import { describe, expect, it } from 'vitest';
import { isNarratorVoice, PAUSES, phrasesOf } from './narrator-voice.ts';

const texts = (line: string) => phrasesOf(line).map((phrase) => phrase.text);

describe('a line cut into phrases', () => {
	it('pauses after each comma, colon and sentence, and longest at the end', () => {
		expect(phrasesOf('Night falls. Everyone, close your eyes.')).toEqual([
			{ text: 'Night falls.', pause: PAUSES.sentence },
			{ text: 'Everyone,', pause: PAUSES.comma },
			{ text: 'close your eyes.', pause: PAUSES.line }
		]);
		expect(phrasesOf('Choose a player: they die.')[0].pause).toBe(PAUSES.colon);
	});

	it('shares the same phrase between characters', () => {
		expect(texts('Seer, open your eyes.')[1]).toBe(texts('Werewolf, open your eyes.')[1]);
	});

	it('keeps numbers, times and quotes whole', () => {
		expect(texts('Pay 1,000 coins at 7:30.')).toEqual(['Pay 1,000 coins at 7:30.']);
		expect(texts('Say "I am the Mayor." Then sit.')).toEqual([
			'Say "I am the Mayor."',
			'Then sit.'
		]);
	});

	it('leaves out what says nothing', () => {
		expect(phrasesOf('')).toEqual([]);
		expect(texts('Wait ... now.')).toEqual(['Wait ...', 'now.']);
		expect(texts('One.\n  Two.')).toEqual(['One.', 'Two.']);
	});
});

it('knows its voices', () => {
	expect(isNarratorVoice('bella')).toBe(true);
	expect(isNarratorVoice('toString')).toBe(false);
});
