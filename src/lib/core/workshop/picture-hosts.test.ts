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

	it("names the hosts of an election game's cards, roles and other pictures", () => {
		const game = {
			types: [{ id: 'outlaw', image: 'https://roles.example.org/o.png' }],
			election: {
				policies: { cards: [{ id: 'fair', image: 'https://cards.example.org/f.png' }] },
				pictures: { back: 'https://backs.example.org/b.png', yes: '/icons/yes.svg' }
			}
		};
		expect(pictureHosts({ game }).toSorted()).toEqual([
			'backs.example.org',
			'cards.example.org',
			'roles.example.org'
		]);
	});

	it("leaves out links that aren't pictures, and pictures held in the file", () => {
		expect(
			pictureHosts({
				characters: [{ id: 'x', almanac: 'https://wiki.example.org', image: 'http://a.org/x.png' }]
			})
		).toEqual([]);
	});
});
