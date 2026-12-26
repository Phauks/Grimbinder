import { describe, expect, it } from 'vitest';
import type { Credit } from '#lib/core/data/credits.ts';
import {
	creditableParts,
	creditsByWork,
	holdsCredits,
	readItemCredits,
	withCredits,
	withoutCredits,
	withoutPerson,
	type PartCredits
} from './item-credits.ts';

const seer = { id: 'seer', name: 'Seer', team: 'villager', ability: 'Look at a player.' };
const icon: Credit = { name: 'Ana Reyes', link: 'https://ana.example/', work: 'art' };
const words: Credit = { name: 'Jo Tanaka', work: 'flavour' };
const part = (place: string, ...people: Credit[]): PartCredits => ({ place, people });
const DOT = 'data:image/png;base64,AAAA';

describe("reading an item's credits", () => {
	it('keeps several people on one part, each credit once', () => {
		expect(
			readItemCredits([{ place: 'characters.seer', name: ' Seer ', people: [icon, words, icon] }])
		).toEqual([{ place: 'characters.seer', name: 'Seer', people: [icon, words] }]);
	});

	it.each([
		['a part of no kind', [part('elsewhere.seer', icon)]],
		['a part twice', [part('item', words), part('item', words)]],
		['a part with nobody', [part('item')]],
		['work that part never has', [part('sounds.bell', icon)]],
		['a link that is not https', [part('item', { ...words, link: 'http://jo.example' })]],
		['a script for a link', [part('item', { ...words, link: 'javascript:alert(1)' })]],
		['other work with no words', [part('item', { name: 'Jo', work: 'other' })]],
		['no name', [part('item', { name: ' ', work: 'art' })]],
		[
			'more people than fit',
			[part('item', ...Array.from({ length: 21 }, (_, i) => ({ ...words, name: `P${i}` })))]
		]
	])('refuses %s', (_, credits) => {
		expect(readItemCredits(credits)).toBeUndefined();
	});
});

describe('credits and the file', () => {
	const credits = [part('item', words), part('characters.seer', icon, words)];

	it('go on the characters of a script, a collection, a game and a character alone', () => {
		const credited = { ...seer, credit: { people: [icon, words] } };
		expect(withCredits([{ id: '_meta', name: 'Mine' }, 'imp', seer], credits)).toEqual([
			{ id: '_meta', name: 'Mine' },
			'imp',
			credited
		]);
		expect(withCredits({ id: 'set', characters: ['imp', seer] }, credits)).toEqual({
			id: 'set',
			characters: ['imp', credited]
		});
		expect(withCredits(seer, credits)).toEqual(credited);
	});

	it('leave the file as it is published, with what its maker wrote', () => {
		const made = { ...seer, credit: { by: 'Harbourmaster' } };
		const downloaded = withCredits([made], credits);
		expect(holdsCredits(downloaded)).toBe(true);
		expect(withoutCredits(downloaded)).toEqual([made]);
		expect(holdsCredits([made])).toBe(false);
	});

	it("take the place of a sound's one line", () => {
		const pack = {
			id: 'p',
			sounds: [{ id: 'bell', name: 'Bell', credit: 'J. Doe', licence: 'CC0' }]
		};
		const [bell] = creditableParts('sound-pack', pack);
		expect(bell).toMatchObject({
			place: 'sounds.bell',
			name: 'Bell',
			people: [{ name: 'J. Doe', work: 'sounds' }]
		});
		expect(withCredits(pack, [part(bell.place, ...bell.people)])).toEqual({
			id: 'p',
			sounds: [{ id: 'bell', name: 'Bell', licence: 'CC0', people: bell.people }]
		});
	});
});

describe('the parts to credit', () => {
	it("are the file's own characters, with who is credited already", () => {
		const file = [{ id: '_meta', name: 'Mine' }, 'imp', { id: 'chef' }, seer];
		expect(creditableParts('script', withCredits(file, [part('characters.seer', icon)]))).toEqual([
			expect.objectContaining({ place: 'characters.seer', name: 'Seer', people: [icon] })
		]);
	});

	it('are the pictures of an art pack, a background and a clock', () => {
		const places = (...args: Parameters<typeof creditableParts>) =>
			creditableParts(...args).map(({ place }) => place);
		expect(places('art-pack', { pictures: { seer: DOT, wolf: { good: DOT, evil: DOT } } })).toEqual(
			['art.seer', 'art.wolf']
		);
		expect(
			places('background', {
				layers: [{ kind: 'glow' }, { kind: 'picture', name: 'Sea', picture: DOT }]
			})
		).toEqual(['layers.1']);
		expect(
			places('nomination-clock', {
				face: DOT,
				hand: { picture: DOT, base: 1 },
				marks: { raised: DOT }
			})
		).toEqual(['clock.face', 'clock.hand', 'clock.marks.raised']);
	});
});

it('lists each person once for each kind of work, with their parts', () => {
	const keeper = { ...part('characters.keeper', icon), name: 'Keeper' };
	const first = part('characters.seer', { name: 'ana reyes', work: 'art' }, words);
	const whole = part('item', words, { name: 'Lu', work: 'translation', detail: 'Spanish' });
	expect(creditsByWork([whole, first, keeper])).toEqual([
		{ work: 'flavour', people: [{ name: 'Jo Tanaka', details: [], parts: [first] }] },
		{
			work: 'art',
			people: [{ name: 'ana reyes', link: icon.link, details: [], parts: [first, keeper] }]
		},
		{ work: 'translation', people: [{ name: 'Lu', details: ['Spanish'], parts: [] }] }
	]);
});

it('takes a person off every part, however their name was typed', () => {
	expect(
		withoutPerson([part('item', words), part('characters.seer', icon, words)], ' jo  TANAKA')
	).toEqual([part('characters.seer', icon)]);
});
