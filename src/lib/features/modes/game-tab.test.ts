import { expect, it } from 'vitest';
import { tabIn } from './game-tab.ts';

it('opens the tab an address names, and no other', () => {
	expect(tabIn('#script')).toBe('script');
	expect(tabIn('#public')).toBe('settings');
	expect(tabIn('#back')).toBeUndefined();
	expect(tabIn('')).toBeUndefined();
});
