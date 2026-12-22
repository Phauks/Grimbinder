import { describe, expect, it } from 'vitest';
import {
	issuePath,
	MAX_ISSUE_TEXT,
	MAX_ISSUE_TITLE,
	parseIssuePath,
	readIssue,
	readReply,
	withIssue,
	type WorkshopIssue
} from './workshop-issues.ts';

const ID = 'abcdefghij';

describe('issue paths', () => {
	it.each([
		[issuePath(ID), { id: ID }],
		[issuePath(ID, 14), { id: ID, n: 14 }],
		[issuePath(ID, 14, 'reply'), { id: ID, n: 14, action: 'reply' }],
		[issuePath(ID, 14, 'state'), { id: ID, n: 14, action: 'state' }]
	])('reads %s back', (path, target) => {
		expect(parseIssuePath(path)).toEqual(target);
	});

	it.each(['/api/workshop/items/abcdefghij', `${issuePath(ID)}/0`, `${issuePath(ID, 1)}/shout`])(
		'is not %s',
		(path) => {
			expect(parseIssuePath(path)).toBeUndefined();
		}
	);
});

describe('readIssue', () => {
	const issue = { title: 'No count for 6', text: 'We are often 6.', version: 1 };

	it('reads one, trimmed', () => {
		expect(readIssue({ ...issue, title: ' No count for 6 ' })).toEqual(issue);
	});

	it.each([
		['no title', { ...issue, title: ' ' }],
		['no words', { ...issue, text: '' }],
		['a long title', { ...issue, title: 'a'.repeat(MAX_ISSUE_TITLE + 1) }],
		['no version', { ...issue, version: 0 }],
		['not an object', 'issue']
	])('refuses %s', (_, body) => {
		expect(readIssue(body)).toBeUndefined();
	});
});

describe('readReply', () => {
	it('is its words, or nothing when empty or too long', () => {
		expect(readReply({ text: ' Fixed. ' })).toBe('Fixed.');
		expect(readReply({ text: ' ' })).toBeUndefined();
		expect(readReply({ text: 'a'.repeat(MAX_ISSUE_TEXT + 1) })).toBeUndefined();
	});
});

describe('withIssue', () => {
	const issue = (n: number, open = true): WorkshopIssue => ({
		n,
		author: 'sam',
		title: `Issue ${n}`,
		version: 1,
		at: n,
		open,
		replies: 0
	});
	const issues = { open: 2, list: [issue(3), issue(2), issue(1, false)] };

	it('adds one, first of the open ones', () => {
		const after = withIssue(issues, 4, issue(4));
		expect(after.open).toBe(3);
		expect(after.list.map((i) => i.n)).toEqual([4, 3, 2, 1]);
	});

	it('moves a closed one after the open ones', () => {
		const after = withIssue(issues, 3, issue(3, false));
		expect(after.open).toBe(1);
		expect(after.list.map((i) => i.n)).toEqual([2, 3, 1]);
	});

	it('takes a deleted one out', () => {
		expect(withIssue(issues, 2, undefined)).toEqual({ open: 1, list: [issue(3), issue(1, false)] });
	});
});
