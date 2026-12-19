import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { isFormerHost, retiringServiceWorker } from '../worker/former-domain.ts';
import { BRAND, SITE_URL } from '#lib/core/brand.ts';

describe('the former addresses', () => {
	it('knows the old host and not the current one', () => {
		for (const host of BRAND.formerDomains) expect(isFormerHost(host)).toBe(true);
		expect(isFormerHost(BRAND.domain)).toBe(false);
	});

	it('retires the kept copy and sends open pages to the current address', () => {
		const script = retiringServiceWorker();
		expect(script).toContain('skipWaiting()');
		expect(script).toContain('caches.delete');
		expect(script).toContain('registration.unregister()');
		expect(script).toContain(`page.navigate(${JSON.stringify(SITE_URL)} + from.pathname`);
		// It is valid JavaScript.
		expect(() => new Script(script)).not.toThrow();
	});
});
