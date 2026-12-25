import { describe, expect, it } from 'vitest';
import { BOTC_SCRIPTS, knownSite, knownSiteScript, numberedPage } from './known-sites.ts';

describe('sites whose links the app opens without their connector', () => {
	const { item } = BOTC_SCRIPTS;

	it('reads the script a link names, with its version or without', () => {
		expect(knownSiteScript('https://www.botcscripts.com/script/42/1.0.0')).toEqual({
			item,
			number: 42,
			version: '1.0.0'
		});
		expect(knownSiteScript('https://botcscripts.com/script/42')).toEqual({ item, number: 42 });
		expect(knownSiteScript('https://example.com/script/42')).toBeUndefined();
	});

	it('reads the HomeBrew Wiki’s and Bloodstar’s links, on Bloodstar’s former address too', () => {
		expect(knownSiteScript('https://botchomebrew.wiki/s/phantasmal-flames')).toEqual({
			item: 'pe4q4jzg89',
			id: 'phantasmal-flames'
		});
		const fall = { item: '2dmkqttemi', id: 'AlexS/Fall_of_Rome' };
		for (const link of [
			'https://bloodstar.clocktica.com/p/AlexS/Fall_of_Rome/almanac.html',
			'https://bloodstar.clocktica.com/p/AlexS/Fall_of_Rome/script.json',
			'https://www.bloodstar.xyz/p/AlexS/Fall_of_Rome/almanac.html',
			'bloodstar.xyz/p/AlexS/Fall_of_Rome/script.json'
		])
			expect(knownSiteScript(link), link).toEqual(fall);
		expect(knownSiteScript('https://notbloodstar.xyz/p/AlexS/Fall_of_Rome/script.json')).toBe(
			undefined
		);
	});

	it('writes a numbered script’s page', () => {
		expect(knownSite(item)).toBe(BOTC_SCRIPTS);
		expect(numberedPage(BOTC_SCRIPTS, 42, '1.0.0')).toBe(
			'https://www.botcscripts.com/script/42/1.0.0'
		);
		expect(numberedPage(BOTC_SCRIPTS, 42)).toBe('https://www.botcscripts.com/script/42');
	});
});
