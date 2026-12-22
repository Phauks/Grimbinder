import { describe, expect, it } from 'vitest';
import { speakersIn, talkSeats } from './step-talk.svelte.ts';

describe('who a night step talks with', () => {
	it('is the one player it wakes', () => {
		expect(talkSeats(['a'], false)).toEqual(['a']);
		expect(talkSeats([], false)).toEqual([]);
	});

	it('is nobody when several wake who must not learn of each other', () => {
		expect(talkSeats(['a', 'b'], false)).toEqual([]);
	});

	it('is everyone where they learn each other', () => {
		expect(talkSeats(['a', 'b'], true)).toEqual(['a', 'b']);
	});

	it('leaves out a seat no phone holds', () => {
		expect(speakersIn({ ann: 'a', cal: 'c' }, ['a', 'b'])).toEqual(['ann']);
	});
});
