import { beforeEach, describe, expect, it, vi } from 'vitest';

// As the built app starts: with none of the wording yet but what its modules brought.
vi.mock('#lib/i18n/english-at-start.ts', () => ({}));

describe('wording no module of the screen names', () => {
	beforeEach(() => vi.resetModules());

	it('shows nothing until the rest of the wording is here, never the key', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { say, t } = await import('#lib/i18n/locale.svelte.ts');
		expect(t('common.cancel')).toBe('');
		expect(say({ key: 'common.none' })).toBe('');
		expect(warn.mock.calls[0][0]).toContain('common.cancel');
		// Every word loads here, which takes longer than the usual second beside the other tests.
		await vi.waitFor(() => expect(t('common.cancel')).toBe('Cancel'), { timeout: 20_000 });
		expect(say({ key: 'common.none' })).toBe('None');
	}, 30_000);

	it('shows the words a module brought at once', async () => {
		const { addEnglish } = await import('#lib/i18n/english.ts');
		const { t } = await import('#lib/i18n/locale.svelte.ts');
		addEnglish({ 'common.cancel': 'Cancel' });
		expect(t('common.cancel')).toBe('Cancel');
	});
});
