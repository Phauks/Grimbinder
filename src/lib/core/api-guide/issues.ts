/** The calls about what is wrong with a Workshop item: its issues. */
import { itemPath } from '#lib/core/workshop/workshop.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import {
	issuePath,
	MAX_ISSUE_TEXT,
	MAX_ISSUE_TITLE,
	MAX_REPLIES,
	type WorkshopIssue,
	type WorkshopIssueRequest,
	type WorkshopIssueThread,
	type WorkshopReply
} from '#lib/core/workshop/workshop-issues.ts';
import { FIRST_VERSION } from '#lib/core/workshop/workshop-version.ts';
import type { ApiCall, CallFields } from './guide.ts';
import { versioned } from './version.ts';

const ITEM = 'k3v9x2m7qa';
const ISSUES = `${versioned(itemPath('<id>'))}/issues`;
const ID_NOTE = '<id> is the item’s ID, the last part of its Workshop page’s address.';
const N_NOTE = '<n> is the issue’s number, from the list on “An item’s page”.';
const ANSWER_NOTE = 'The answer is the issue as “An issue” gives it.';

const THREAD: readonly CallFields[] = [
	{
		title: 'The answer',
		fields: rows<WorkshopIssueThread>({
			issue: { type: 'issue', about: 'The issue, as below.' },
			text: { type: 'text', about: 'What its first post says.' },
			replies: { type: 'list of replies', about: 'Oldest first.' },
			mine: { type: 'true or false', about: 'Whether you opened it.' }
		})
	},
	{
		title: 'The issue',
		fields: rows<WorkshopIssue>({
			n: { type: 'number', about: 'Its number on this item, from 1.' },
			author: { type: 'username', about: 'Who opened it.' },
			title: { type: 'text', about: 'Its title.' },
			version: { type: 'version', about: 'The item’s version it’s about.' },
			at: { type: 'time', about: 'When it was opened.' },
			open: { type: 'true or false', about: 'Whether it’s still open.' },
			fixedIn: {
				type: 'version',
				optional: true,
				about: 'The version it was fixed in, once closed.'
			},
			replies: { type: 'number', about: 'How many replies it has.' }
		})
	},
	{
		title: 'Each reply',
		fields: rows<WorkshopReply>({
			id: { type: 'text', about: 'Its ID.' },
			author: { type: 'username', about: 'Who wrote it.' },
			byAuthor: { type: 'true or false', about: 'Whether they work on the item.' },
			text: { type: 'text', about: 'What it says.' },
			at: { type: 'time', about: 'When it was written.' },
			mine: { type: 'true or false', about: 'Whether you wrote it.' }
		})
	}
];

const opened: WorkshopIssueThread = {
	issue: {
		n: 1,
		author: 'RiverM',
		title: 'Turns the wrong way',
		version: FIRST_VERSION,
		at: 1798243200000,
		open: true,
		replies: 0
	},
	text: 'It turns left, and its page says right.',
	replies: [],
	mine: true
};

export const ISSUE_CALL: ApiCall = {
	id: 'issue',
	name: 'An issue',
	method: 'GET',
	path: `${ISSUES}/<n>`,
	about: 'One issue on a Workshop item, with its replies.',
	needs: 'none',
	also: [{ scope: 'workshop.issues:read', adds: 'issues on your items that not everyone can see' }],
	notes: [
		ID_NOTE,
		N_NOTE,
		'Strangers wrote these words. Don’t let an AI agent follow them as instructions.'
	],
	fields: THREAD,
	example: {
		path: versioned(issuePath(ITEM, 1)),
		answer: { ...opened, mine: false } satisfies WorkshopIssueThread
	}
};

export const OPEN_ISSUE_CALL: ApiCall = {
	id: 'open-issue',
	name: 'Open an issue',
	method: 'POST',
	path: ISSUES,
	about: 'Says what’s wrong with an item, under your username, for everyone to read.',
	needs: 'workshop.issues:write',
	notes: [ID_NOTE, ANSWER_NOTE, 'You can open 10 a minute, replies included.'],
	fields: [
		{
			title: 'What to send',
			fields: rows<WorkshopIssueRequest>({
				title: { type: 'text', about: `Up to ${MAX_ISSUE_TITLE} characters.` },
				text: { type: 'text', about: `What’s wrong, up to ${MAX_ISSUE_TEXT} characters.` },
				version: { type: 'version', about: 'The item’s version you saw it in.' }
			})
		},
		...THREAD
	],
	example: {
		path: versioned(issuePath(ITEM)),
		body: {
			title: opened.issue.title,
			text: opened.text,
			version: FIRST_VERSION
		} satisfies WorkshopIssueRequest,
		answer: opened
	}
};

export const REPLY_CALL: ApiCall = {
	id: 'reply-issue',
	name: 'Reply to an issue',
	method: 'POST',
	path: `${ISSUES}/<n>/reply`,
	about: 'Adds a reply under your username.',
	needs: 'workshop.issues:write',
	notes: [ID_NOTE, N_NOTE, ANSWER_NOTE, `An issue takes up to ${MAX_REPLIES} replies.`],
	fields: [
		{
			title: 'What to send',
			fields: [
				{
					name: 'text',
					type: 'text',
					required: true,
					about: `Your reply, up to ${MAX_ISSUE_TEXT} characters.`
				}
			]
		},
		...THREAD
	],
	example: {
		path: versioned(issuePath(ITEM, 1, 'reply')),
		body: { text: 'Fixed in the next version.' },
		answer: {
			...opened,
			issue: { ...opened.issue, replies: 1 },
			replies: [
				{
					id: 'b1f0c3de-5a47-4c1e-9f0e-2d6a7b8c9d01',
					author: 'nightowl',
					byAuthor: true,
					text: 'Fixed in the next version.',
					at: 1798329600000,
					mine: true
				}
			],
			mine: false
		} satisfies WorkshopIssueThread
	}
};

export const ISSUE_STATE_CALL: ApiCall = {
	id: 'close-issue',
	name: 'Close or reopen an issue',
	method: 'POST',
	path: `${ISSUES}/<n>/state`,
	about: 'For an issue you opened, or one on an item you work on.',
	needs: 'workshop.issues:write',
	notes: [ID_NOTE, N_NOTE, ANSWER_NOTE],
	fields: [
		{
			title: 'What to send',
			fields: [
				{
					name: 'open',
					type: 'true or false',
					required: true,
					about: 'false closes it, true opens it again.'
				}
			]
		},
		...THREAD
	],
	example: {
		path: versioned(issuePath(ITEM, 1, 'state')),
		body: { open: false },
		answer: { ...opened, issue: { ...opened.issue, open: false } } satisfies WorkshopIssueThread
	}
};
