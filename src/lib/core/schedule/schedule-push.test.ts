import { describe, expect, it } from 'vitest';
import {
	isSchedulePagePath,
	scheduleNoticeMessage,
	scheduleNoticeTtl,
	schedulePagePath,
	scheduleOpenMessage,
	scheduleOpenNotification
} from './schedule-push.ts';

describe('scheduled game open push', () => {
	it('carries the id and name, never a room code', () => {
		const message = scheduleOpenMessage('abcdefghij', '  Thursday town  ');
		expect(message).toEqual({ type: 'scheduled-open', id: 'abcdefghij', name: 'Thursday town' });
	});

	it('fills the name in once, as written', () => {
		const words = { title: '{name} is open', body: 'Tap to join.' };
		const shown = scheduleOpenNotification(scheduleOpenMessage('abcdefghij', '$& {name}'), words);
		expect(shown).toEqual({ title: '$& {name} is open', body: 'Tap to join.' });
	});

	it('writes a notice with the start as this device reads it', () => {
		const message = scheduleNoticeMessage('soon', 'abcdefghij', 'Town {when}', 5);
		const words = { title: '{name} is coming up', body: 'Starts {when}' };
		expect(scheduleOpenNotification(message, words, 'Thu 7:30 PM')).toEqual({
			title: 'Town {when} is coming up',
			body: 'Starts Thu 7:30 PM'
		});
	});

	it('holds a reminder for an off device only until the start', () => {
		expect(scheduleNoticeTtl('soon', 900_000, 0)).toBe(900);
		expect(scheduleNoticeTtl('cancelled', 900_000, 0)).toBe(24 * 60 * 60);
	});

	it("opens the game's page", () => {
		expect(isSchedulePagePath(schedulePagePath('abcdefghij'))).toBe(true);
		expect(isSchedulePagePath('/scheduled/x')).toBe(false);
		expect(isSchedulePagePath('https://example.com/scheduled/abcdefghij')).toBe(false);
	});
});
