import { describe, expect, it } from 'vitest';
import { readPublish } from './workshop.ts';
import { readPeopleChange } from './workshop-people.ts';
import { BETA_CODE_LETTERS, readBetaCode, readShareChange } from './workshop-share.ts';

describe('beta codes', () => {
	it('reads one as people type it', () => {
		expect(readBetaCode('abcd-efgh')).toBe('ABCDEFGH');
		expect(readBetaCode(' ABCD EFGH ')).toBe('ABCDEFGH');
	});

	it('refuses the wrong length or letters it never uses', () => {
		for (const bad of ['ABCD', 'ABCDEFGHJ', 'ABCDEFG!', 7, null]) {
			expect(readBetaCode(bad)).toBeUndefined();
		}
		expect(BETA_CODE_LETTERS).toHaveLength(32);
	});
});

describe('readShareChange', () => {
	it('reads one change at a time', () => {
		expect(readShareChange({ access: 'link' })).toEqual({ access: 'link' });
		expect(readShareChange({ code: 'new' })).toEqual({ code: 'new' });
		expect(readShareChange({ access: 'friends' })).toBeUndefined();
		expect(readShareChange({ code: 'ABCDEFGH' })).toBeUndefined();
		expect(readShareChange(null)).toBeUndefined();
	});
});

describe('roles', () => {
	it('an invitation says what someone may do', () => {
		expect(readPeopleChange({ action: 'invite', name: 'Ana', role: 'tester' })).toEqual({
			action: 'invite',
			name: 'Ana',
			role: 'tester'
		});
		expect(readPeopleChange({ action: 'invite', name: 'Ana', role: 'owner' })).toBeUndefined();
	});
});

describe('publishing a beta', () => {
	const item = {
		kind: 'script',
		name: 'Mine',
		about: '',
		game: 'botc',
		tags: [],
		ai: [],
		notes: '',
		access: 'people',
		needs: [],
		file: ['outlaw'],
		checksum: `sha256-${'0'.repeat(64)}`
	};

	it('is only for a new version of an item already there', () => {
		expect(readPublish({ ...item, beta: true })).toBeUndefined();
		expect(readPublish({ ...item, id: 'k3j4h5g6f7', beta: true })?.beta).toBe(true);
		expect(readPublish({ ...item, access: 'nobody' })).toBeUndefined();
	});
});
