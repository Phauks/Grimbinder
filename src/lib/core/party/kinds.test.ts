import { expect, it } from 'vitest';
import { PARTY_KINDS } from './kinds.ts';
import { PARTY_RULES } from './registry.ts';

it('lists every party game the registry runs', () => {
	expect([...PARTY_KINDS].sort()).toEqual(Object.keys(PARTY_RULES).sort());
});
