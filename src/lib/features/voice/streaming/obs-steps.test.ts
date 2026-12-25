import { describe, expect, it } from 'vitest';
import { namedParts, OBS_CHECKED, obsCheckedOn, obsHelp, obsSteps } from './obs-steps.ts';

const named = (text: string) =>
	namedParts(text)
		.filter((part) => part.named)
		.map((part) => part.text);

describe('setting up OBS', () => {
	it('fills in and marks every word OBS shows', () => {
		const [, add, fill, mute, delay, start] = obsSteps();
		expect(named(add!.text)).toEqual(['Sources', '+', 'Browser', 'Add a new Browser']);
		expect(named(fill!.text)).toEqual(['URL', 'Width', 'Height', 'Control audio via OBS']);
		expect(named(mute!.text)).toEqual([
			'Audio Mixer',
			'Desktop Audio',
			'Mic/Aux',
			'Stream my voice'
		]);
		expect(named(delay!.text)).toEqual(['Settings > Advanced', 'Stream Delay']);
		expect(named(start!.text)).toEqual(['Browser', 'Start Streaming']);
	});

	it('changes none of the words', () => {
		for (const { text } of [...obsSteps(), ...obsHelp()]) {
			expect(
				namedParts(text)
					.map((part) => part.text)
					.join('')
			).toBe(text);
			expect(text).not.toMatch(/[{}]/);
		}
	});

	it('says a day the steps were really checked, never one to come', () => {
		expect(new Date(OBS_CHECKED.at).getTime()).toBeLessThanOrEqual(Date.now());
		expect(obsCheckedOn('UTC')).toMatch(/^\d+ \w+ \d{4}$/);
	});
});
