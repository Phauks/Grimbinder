import { describe, expect, it } from 'vitest';
import {
	cleanSavedReplies,
	MAX_SAVED_REPLIES,
	MAX_SAVED_REPLY,
	parseSavedReplies,
	withSavedReply
} from './saved-replies.ts';

describe('saved replies', () => {
	it('keeps each reply once, trimmed, and none that are empty', () => {
		expect(cleanSavedReplies([' Yes ', '', 'No', '  ', 'Yes'])).toEqual(['Yes', 'No']);
	});

	it('keeps no more, and none longer, than there is room for', () => {
		const many = Array.from({ length: MAX_SAVED_REPLIES + 3 }, (_, i) => `Reply ${i}`);
		expect(cleanSavedReplies(many)).toHaveLength(MAX_SAVED_REPLIES);
		expect(cleanSavedReplies(['a'.repeat(500)])[0]).toHaveLength(MAX_SAVED_REPLY);
	});

	it('tells a list never made from one emptied on purpose', () => {
		expect(parseSavedReplies(undefined)).toBeNull();
		expect(parseSavedReplies('Yes')).toBeNull();
		expect(parseSavedReplies([])).toEqual([]);
		expect(parseSavedReplies(['Yes', 4, null])).toEqual(['Yes']);
	});

	it('goes into the field without losing what was typed', () => {
		const saved = ['Yes', 'No'];
		expect(withSavedReply('', 'Yes', saved)).toBe('Yes');
		expect(withSavedReply('Yes', 'No', saved)).toBe('No');
		expect(withSavedReply('Hi Cat. ', 'No', saved)).toBe('Hi Cat. No');
	});
});
