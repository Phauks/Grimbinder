import { describe, expect, it } from 'vitest';
import { CONSENT_WORDING } from '#lib/core/record/record-rules.ts';
import { en } from '#lib/i18n/messages/en.ts';

/**
 * The words people agree to before they are recorded, as they were on each consent wording's
 * date (consent-wording.md, condition 6): each yes keeps CONSENT_WORDING, so we can show what it
 * was given to. Changing any of these words means a new date in CONSENT_WORDING and a new entry
 * here, so an old yes never points at words it wasn't given to.
 */
const WORDS: Record<string, Record<string, string>> = {
	'2026-12-24': {
		'voice.record.title': 'Record you in this game?',
		'voice.record.body':
			'After the game, {name} can download everything that was recorded, including private and night talks, and may share it. We delete our copy after 30 days.',
		'voice.record.voice': 'Record my voice',
		'voice.record.camera': 'Record my camera',
		'voice.record.cameraWhen':
			'Only in Town during the day, while you talk and for up to 2 seconds after. Everyone in the call can watch it later. Make sure nobody else is in view.',
		'voice.record.cameraCant': 'This browser can’t record a camera',
		'voice.record.near':
			'Your microphone also picks up people near you. Leave this off if any of them don’t want to be recorded.',
		'voice.record.small':
			'For people 18 or over. You can say no and still play. You can turn these off in Call at any time, and delete recordings of you within the 30 days. We can’t delete a copy {name} has already downloaded.',
		'voice.record.done': 'Done',
		'account.adult.recording':
			'Being recorded is for adults, because a recording can be downloaded and shared.'
	}
};

describe('the consent wording', () => {
	it('is the one CONSENT_WORDING names', () => {
		const said = WORDS[CONSENT_WORDING];
		expect(said, `no words kept for ${CONSENT_WORDING}: add them here`).toBeDefined();
		const now = Object.fromEntries(
			Object.keys(said).map((key) => [key, (en as unknown as Record<string, string>)[key]])
		);
		expect(
			now,
			'the consent words changed: set a new CONSENT_WORDING date and keep them here'
		).toEqual(said);
	});
});
