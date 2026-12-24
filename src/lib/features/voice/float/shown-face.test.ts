import { describe, expect, it } from 'vitest';
import { nextShown } from './shown-face.ts';

const HERE = ['storyteller', 'ana', 'ben'];

describe('whose face the small call window shows', () => {
	it('starts with the first person there, or whoever is talking', () => {
		expect(nextShown(undefined, HERE, [])).toEqual({ id: 'storyteller', wait: false });
		expect(nextShown(undefined, HERE, ['ben'])).toEqual({ id: 'ben', wait: false });
		expect(nextShown(undefined, [], [])).toEqual({ id: undefined, wait: false });
	});

	it('goes to the next person who talks, once they go on talking', () => {
		expect(nextShown('ana', HERE, ['ben'])).toEqual({ id: 'ben', wait: true });
	});

	it('stays with someone still talking when others join in, and once everyone is quiet', () => {
		expect(nextShown('ana', HERE, ['ben', 'ana'])).toEqual({ id: 'ana', wait: false });
		expect(nextShown('ana', HERE, [])).toEqual({ id: 'ana', wait: false });
	});

	it('leaves someone who left at once', () => {
		expect(nextShown('ana', ['storyteller', 'ben'], ['ben'])).toEqual({ id: 'ben', wait: false });
		expect(nextShown('ana', ['storyteller', 'ben'], [])).toEqual({
			id: 'storyteller',
			wait: false
		});
	});

	it('never shows you, or anyone this device hears only elsewhere', () => {
		expect(nextShown('ana', HERE, ['you'])).toEqual({ id: 'ana', wait: false });
	});
});
