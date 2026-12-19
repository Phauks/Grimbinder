import { describe, expect, it } from 'vitest';
import {
	isSchedulePagePath,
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

	it("opens the game's page", () => {
		expect(isSchedulePagePath(schedulePagePath('abcdefghij'))).toBe(true);
		expect(isSchedulePagePath('/scheduled/x')).toBe(false);
		expect(isSchedulePagePath('https://example.com/scheduled/abcdefghij')).toBe(false);
	});
});
