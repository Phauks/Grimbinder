import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Loudspeaker } from './loudspeaker.ts';

const speaker = new Loudspeaker();
afterEach(() => speaker.stop());

describe('a voice in the browser', () => {
	it('moves to Web Audio above 100% and back to its element below', async () => {
		const context = new AudioContext();
		const { stream } = context.createMediaStreamDestination();
		const element = new Audio();
		const voice = speaker.add(element, stream);
		voice.at(0.5);
		expect([element.volume, element.muted]).toEqual([0.5, false]);

		// Web Audio waits for a tap here, and the element goes on playing until it starts.
		voice.at(2);
		expect([element.volume, element.muted]).toEqual([1, false]);
		await userEvent.click(document.body);
		await expect.poll(() => element.muted).toBe(true);

		voice.at(0.25);
		expect([element.volume, element.muted]).toEqual([0.25, false]);
		voice.at(0);
		expect(element.muted).toBe(true);
		voice.stop();
		await context.close();
	});
});
