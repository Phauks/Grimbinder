import { describe, expect, it } from 'vitest';
import { MAX_GRIMOIRE_BYTES } from '#lib/core/sync/room.ts';
import {
	isClosedStatus,
	isReportStatus,
	parseReportDraft,
	parseReportGamePath,
	parseReportIdPath,
	parseReportScriptPath,
	RECORDING_CHAT,
	reportedThing,
	REPORT_LIMITS,
	REPORT_STATUSES
} from './reports-protocol.ts';

describe('parseReportDraft', () => {
	it('keeps a well-formed report, trimmed, and drops empty optional fields', () => {
		expect(
			parseReportDraft({
				kind: 'bug',
				title: '  Night order skips the Apothecary ',
				body: 'Steps',
				contact: '  ',
				build: 'v0.0.1'
			})
		).toEqual({
			kind: 'bug',
			title: 'Night order skips the Apothecary',
			body: 'Steps',
			build: 'v0.0.1'
		});
	});

	it('refuses unknown kinds, missing text and anything too long', () => {
		expect(parseReportDraft({ kind: 'spam', title: 'x', body: 'y' })).toHaveProperty('error');
		expect(parseReportDraft({ kind: 'bug', title: '', body: 'y' })).toHaveProperty('error');
		expect(
			parseReportDraft({ kind: 'bug', title: 'x', body: 'y'.repeat(REPORT_LIMITS.body + 1) })
		).toHaveProperty('error');
		expect(parseReportDraft({ kind: 'bug', title: 'x', body: 'y', details: 3 })).toHaveProperty(
			'error'
		);
		expect(parseReportDraft(null)).toHaveProperty('error');
	});
});

describe('what a report is about (the Dec 22 admin review)', () => {
	const base = { kind: 'removal', title: 'x', body: 'y' };

	it('keeps the kind and id alone, and the person in a game', () => {
		const about = { kind: 'game', id: '123456', person: 'seat-1', name: 'Mine' };
		expect(parseReportDraft({ ...base, about })).toEqual({
			...base,
			about: { kind: 'game', id: '123456', person: 'seat-1' }
		});
	});

	it('refuses another kind, no id and too long an id', () => {
		for (const about of [
			{ kind: 'server', id: 'x' },
			{ kind: 'account' },
			{ kind: 'account', id: 'x'.repeat(81) },
			'account'
		]) {
			expect(parseReportDraft({ ...base, about })).toHaveProperty('error');
		}
	});

	it('keeps the rule broken only for the kinds that ask for it', () => {
		expect(parseReportDraft({ ...base, rule: 'spam' })).toHaveProperty('rule', 'spam');
		expect(parseReportDraft({ ...base, kind: 'bug', rule: 'spam' })).not.toHaveProperty('rule');
		expect(parseReportDraft({ ...base, rule: 'rudeness' })).toHaveProperty('error');
	});
});

describe('a report sent from a script (Trevor, 2026-10-22)', () => {
	const base = { kind: 'data', title: 'x', body: 'y' };
	const script = JSON.stringify([{ id: '_meta', name: 'Trouble Brewing' }, 'barkeep']);

	it('keeps the script as TPI JSON with its name', () => {
		expect(parseReportDraft({ ...base, script, scriptName: 'Trouble Brewing' })).toEqual({
			...base,
			script,
			scriptName: 'Trouble Brewing'
		});
	});

	it('refuses a script that is not a JSON array or is too long', () => {
		expect(parseReportDraft({ ...base, script: '{"id":"_meta"}' })).toHaveProperty('error');
		expect(parseReportDraft({ ...base, script: 'not json' })).toHaveProperty('error');
		expect(
			parseReportDraft({ ...base, script: `["${'x'.repeat(REPORT_LIMITS.script)}"]` })
		).toHaveProperty('error');
	});

	it('drops a script name without a script', () => {
		expect(parseReportDraft({ ...base, scriptName: 'Trouble Brewing' })).toEqual(base);
	});

	it('reads the id from the script path', () => {
		expect(parseReportScriptPath('/api/reports/42/script')).toBe(42);
		expect(parseReportScriptPath('/api/reports/42')).toBeUndefined();
	});
});

describe('a report sent with its game (Trevor, 2026-10-30)', () => {
	const base = { kind: 'bug', title: 'x', body: 'y' };
	const game = JSON.stringify({ saved: { schemaVersion: 1, gameId: 'g' }, layout: 'circle' });

	it('keeps the game file as JSON', () => {
		expect(parseReportDraft({ ...base, game })).toEqual({ ...base, game });
	});

	it('refuses a game file without a saved game, or too long', () => {
		expect(parseReportDraft({ ...base, game: '{"layout":"circle"}' })).toHaveProperty('error');
		expect(parseReportDraft({ ...base, game: '[]' })).toHaveProperty('error');
		expect(parseReportDraft({ ...base, game: 'not json' })).toHaveProperty('error');
		expect(
			parseReportDraft({
				...base,
				game: JSON.stringify({ saved: { x: 'x'.repeat(REPORT_LIMITS.game) } })
			})
		).toHaveProperty('error');
	});

	it('takes as much as a room sends of a whole game', () => {
		expect(REPORT_LIMITS.game).toBe(MAX_GRIMOIRE_BYTES);
	});

	it('reads the id from the game path', () => {
		expect(parseReportGamePath('/api/reports/42/game')).toBe(42);
		expect(parseReportGamePath('/api/reports/42/script')).toBeUndefined();
	});
});

describe('parseReportIdPath', () => {
	it('reads the id from the path', () => {
		expect(parseReportIdPath('/api/reports/42')).toBe(42);
		expect(parseReportIdPath('/api/reports/x')).toBeUndefined();
		expect(parseReportIdPath('/api/reports')).toBeUndefined();
	});
});

describe('a report saved to send while offline', () => {
	const base = { kind: 'bug', title: 'x', body: 'y' };

	it('keeps its send id, so a resend is stored once', () => {
		const sendId = '2f1c0b7e-8d4a-4c55-9a8e-3b2d1f0e9c11';
		expect(parseReportDraft({ ...base, sendId })).toEqual({ ...base, sendId });
	});

	it('refuses a send id that is not short letters, digits and dashes', () => {
		expect(parseReportDraft({ ...base, sendId: 'short' })).toHaveProperty('error');
		expect(parseReportDraft({ ...base, sendId: 'has spaces in it' })).toHaveProperty('error');
		expect(parseReportDraft({ ...base, sendId: 7 })).toHaveProperty('error');
	});
});

describe('report statuses', () => {
	it('has In progress between To do (accepted) and Done (Trevor, 2026-10-27)', () => {
		expect(isReportStatus('in-progress')).toBe(true);
		expect(REPORT_STATUSES.indexOf('in-progress')).toBe(REPORT_STATUSES.indexOf('accepted') + 1);
		expect(REPORT_STATUSES.indexOf('done')).toBe(REPORT_STATUSES.indexOf('in-progress') + 1);
	});
});

describe('closed reports', () => {
	it("are the Done and Won't fix ones", () => {
		expect(REPORT_STATUSES.filter(isClosedStatus)).toEqual(['done', 'declined']);
	});
});

describe('a report about a call recording', () => {
	const id = 'a'.repeat(64);
	const draft = (line: string) =>
		parseReportDraft({
			kind: 'removal',
			title: 'Call recording',
			body: 'x',
			message: { chat: RECORDING_CHAT, line }
		});

	it('names the recording by its id, which no message line is as long as', () => {
		expect(draft(id)).toMatchObject({ message: { chat: RECORDING_CHAT, line: id } });
		expect(reportedThing({ chat: RECORDING_CHAT, line: id })).toBe('recording');
		expect(draft(`${id}0`)).toEqual({ error: 'Bad message' });
		const message = { chat: 'chat-1', line: id };
		expect(parseReportDraft({ kind: 'removal', title: 'x', body: 'x', message })).toEqual({
			error: 'Bad message'
		});
	});
});
