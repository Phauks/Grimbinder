import { describe, expect, it } from 'vitest';
import {
	acceptsJoinRules,
	joinRulesBlocks,
	MAX_JOIN_RULES,
	parseJoinRules,
	parseJoinRulesText,
	stampJoinRules
} from './join-rules.ts';

describe('parseJoinRulesText', () => {
	it('trims, keeps a known template and drops an unknown one', () => {
		expect(parseJoinRulesText({ text: '  Be kind\r\n', template: 'table' })).toEqual({
			text: 'Be kind',
			template: 'table'
		});
		expect(parseJoinRulesText({ text: 'Be kind', template: 'nope' })).toEqual({ text: 'Be kind' });
	});

	it('turns away empty or too long rules', () => {
		expect(parseJoinRulesText({ text: '   ' })).toBeUndefined();
		expect(parseJoinRulesText({ text: 'x'.repeat(MAX_JOIN_RULES + 1) })).toBeUndefined();
		expect(parseJoinRulesText('Be kind')).toBeUndefined();
	});
});

describe('parseJoinRules', () => {
	it('needs the time they changed', () => {
		expect(parseJoinRules({ text: 'Be kind', at: 5 })).toEqual({ text: 'Be kind', at: 5 });
		expect(parseJoinRules({ text: 'Be kind' })).toBeUndefined();
	});
});

describe('stampJoinRules', () => {
	const kept = { text: 'Be kind', template: 'table' as const, at: 10 };

	it('keeps the time when nothing changed, so nobody accepts again', () => {
		expect(stampJoinRules(kept, { text: 'Be kind', template: 'table' }, 99)).toBe(kept);
	});

	it('stamps changed rules now, and clears them', () => {
		expect(stampJoinRules(kept, { text: 'Be kinder' }, 99)).toEqual({ text: 'Be kinder', at: 99 });
		expect(stampJoinRules(kept, undefined, 99)).toBeUndefined();
	});
});

describe('acceptsJoinRules', () => {
	it('asks for the time of the rules now', () => {
		const rules = { text: 'Be kind', at: 10 };
		expect(acceptsJoinRules(rules, 10)).toBe(true);
		expect(acceptsJoinRules(rules, 9)).toBe(false);
		expect(acceptsJoinRules(rules, undefined)).toBe(false);
		expect(acceptsJoinRules(undefined, undefined)).toBe(true);
	});
});

describe('joinRulesBlocks', () => {
	it('reads lines as paragraphs and "- " lines as one list', () => {
		expect(
			joinRulesBlocks('Be kind.\n\nNo harassment:\n- Threats\n* Stalking\nTell the owner.')
		).toEqual([
			{ kind: 'text', text: 'Be kind.' },
			{ kind: 'text', text: 'No harassment:' },
			{ kind: 'list', items: ['Threats', 'Stalking'] },
			{ kind: 'text', text: 'Tell the owner.' }
		]);
	});
});
