import { describe, expect, it } from 'vitest';
import { deviceVoice } from './read-aloud.svelte.ts';

const voice = (name: string, lang: string, localService: boolean, isDefault = false) =>
	({ name, lang, localService, default: isDefault }) as SpeechSynthesisVoice;

describe('deviceVoice', () => {
	it('never picks a voice that a server speaks', () => {
		expect(deviceVoice([voice('Online', 'en-US', false, true)], 'en')).toBeUndefined();
	});

	it("takes the page's language before the device's default voice", () => {
		const voices = [voice('Anna', 'de-DE', true, true), voice('Daniel', 'en_GB', true)];
		expect(deviceVoice(voices, 'en')?.name).toBe('Daniel');
		expect(deviceVoice(voices, 'fr')?.name).toBe('Anna');
	});
});
