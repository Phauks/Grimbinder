import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';

/**
 * People play on laptops, tablets and phones, so wording says "device", and "choose" or "press"
 * in place of "tap" (Trevor, 2026-12-23: "a lot of stuff assumes a phone, not a device").
 * Only wording that is about a phone or a touch screen itself is listed here.
 */
const ABOUT_A_PHONE = [
	/** The Home Screen steps of iPhone and Android. */
	/^settings\.install\./,
	/** Any device's screen, touched or clicked. */
	/^settings\.soundOutputTownHeard$/,
	/** Under Your Hat is played with a phone held to the forehead. */
	/^word-games\.onForehead$/,
	/^showcase\.headsUpLine$/,
	/** Which kind of device a survey is for, or an answer came from. */
	/^surveys\.(device\.hand|from\.phone)$/,
	/** A phone number. */
	/^player\.details\.private$/
];

const PHONE = /\b(?:(?:smart)?phones?|tap(?:s|ped|ping)?|long-press)\b/i;

function words(message: unknown): string {
	return typeof message === 'string' ? message : Object.values(message as object).join(' ');
}

describe('wording for any device', () => {
	it('says device, not phone, and choose or press, not tap', () => {
		const found = Object.entries(en)
			.filter(([key]) => !ABOUT_A_PHONE.some((about) => about.test(key)))
			.filter(([, message]) => PHONE.test(words(message)))
			.map(([key, message]) => `${key}: ${words(message)}`);
		expect(found).toEqual([]);
	});
});
