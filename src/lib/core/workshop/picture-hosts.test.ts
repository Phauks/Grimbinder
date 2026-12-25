import { describe, expect, it } from 'vitest';
import { pictureHosts } from './picture-hosts.ts';

describe('pictureHosts', () => {
	it("names each host a script's logo, background and characters' pictures load from", () => {
		const script = [
			{ id: '_meta', name: 'Harvest', logo: 'https://Logos.example.org/h.png' },
			'outlaw',
			{
				id: 'lantern',
				name: 'Lantern',
				image: ['https://art.example.net/l-good.png', 'https://art.example.net/l-evil.png']
			},
			{ id: 'moth', name: 'Moth', image: 'data:image/png;base64,AAAA' }
		];
		expect(pictureHosts(script)).toEqual(['logos.example.org', 'art.example.net']);
	});

	it("leaves out links that aren't pictures, and pictures held in the file", () => {
		expect(
			pictureHosts({
				characters: [{ id: 'x', almanac: 'https://wiki.example.org', image: 'http://a.org/x.png' }]
			})
		).toEqual([]);
	});
});
