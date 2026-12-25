import { describe, expect, it } from 'vitest';
import { seenBuilds } from './seen-builds.ts';

describe('seenBuilds', () => {
	it('has no previous build on a device that never updated', () => {
		expect(seenBuilds(undefined, 'a')).toEqual({ current: 'a' });
		expect(seenBuilds({ current: 'a' }, 'a')).toEqual({ current: 'a' });
	});

	it('keeps the build an update replaced until the next update', () => {
		const updated = seenBuilds({ current: 'a' }, 'b');
		expect(updated).toEqual({ current: 'b', previous: 'a' });
		expect(seenBuilds(updated, 'b')).toEqual(updated);
		expect(seenBuilds(updated, 'c')).toEqual({ current: 'c', previous: 'b' });
	});

	it('reads a record in another shape as none', () => {
		expect(seenBuilds({ current: 1, previous: 'a' }, 'b')).toEqual({ current: 'b' });
		expect(seenBuilds('a', 'b')).toEqual({ current: 'b' });
	});
});
