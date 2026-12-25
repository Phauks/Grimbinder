import { describe, expect, it } from 'vitest';
import { CADENCE, isNarratorVoice, phrasesOf, type OwnPause } from './narrator-voice.ts';

const texts = (line: string) => phrasesOf(line).map((phrase) => phrase.text);

describe('a line cut into phrases', () => {
	it('pauses after each comma, colon and sentence, and longest at the end', () => {
		expect(phrasesOf('Night falls. Everyone, close your eyes.')).toEqual([
			{ text: 'Night falls.', pause: CADENCE.sentence },
			{ text: 'Everyone,', pause: CADENCE.comma },
			{ text: 'close your eyes.', pause: CADENCE.line }
		]);
		expect(phrasesOf('Choose a player: they die.')[0].pause).toBe(CADENCE.colon);
	});

	it('shares the same phrase between characters', () => {
		expect(texts('Seer, open your eyes.')[1]).toBe(texts('Werewolf, open your eyes.')[1]);
	});

	it('keeps numbers, times and quotes whole', () => {
		expect(texts('Pay 1,000 coins at 7:30.')).toEqual(['Pay 1,000 coins at 7:30.']);
		expect(texts('Say "I am the Saloon Owner." Then sit.')).toEqual([
			'Say "I am the Saloon Owner."',
			'Then sit.'
		]);
	});

	it('leaves out what says nothing', () => {
		expect(phrasesOf('')).toEqual([]);
		expect(texts('Wait ... now.')).toEqual(['Wait ...', 'now.']);
		expect(texts('One.\n  Two.')).toEqual(['One.', 'Two.']);
	});
});

describe('a game sets how it is paced', () => {
	const slow = { comma: 1, colon: 1.5, sentence: 2, line: 3, act: 30 };
	const pauses = (line: string, own?: OwnPause[]) =>
		phrasesOf(line, { ...slow, ...(own ? { pauses: own } : {}) }).map((phrase) => phrase.pause);

	it('reads every line with its usual pauses', () => {
		expect(pauses('Choose a player: they die. Seer, wake.')).toEqual([1.5, 2, 1, 3]);
	});

	it('changes one pause of one line, and leaves the same words elsewhere alone', () => {
		const own = [{ line: 'Night falls. Everyone, close your eyes.', phrase: 1, seconds: 4 }];
		expect(pauses('Night falls. Everyone, close your eyes.', own)).toEqual([4, 1, 3]);
		expect(pauses('Night falls.\n Everyone,  close your eyes.', own)).toEqual([4, 1, 3]);
		expect(pauses('Night falls. Everyone, sleep.', own)).toEqual([2, 1, 3]);
	});

	it('can take a pause away, at the end of a line too', () => {
		expect(pauses('Seer, wake.', [{ line: 'Seer, wake.', phrase: 2, seconds: 0 }])).toEqual([1, 0]);
	});
});

it('knows its voices', () => {
	expect(isNarratorVoice('bella')).toBe(true);
	expect(isNarratorVoice('toString')).toBe(false);
});
