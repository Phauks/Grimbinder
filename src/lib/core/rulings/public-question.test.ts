import { describe, expect, it } from 'vitest';
import { holdsAddress, ownCharacterWords, publicBoard } from './public-question.ts';

describe('a web address in a question or answer to people you do not know', () => {
	it.each([
		'See https://example.com/x',
		'www.example.com',
		'join mygame.gg now',
		'EXAMPLE.COM/a',
		't.me/x',
		'wa.me/1',
		'evil.co/x',
		'some.unusual/place',
		'find me at evil.ru'
	])('is found in "%s"', (text) => expect(holdsAddress('Yes', text)).toBe(true));
	it.each(['Do I say Yes or No?', 'The Imp died.Now what?', 'Night 2.5', 'e.g. the Drunk', ''])(
		'is not seen in "%s"',
		(text) => expect(holdsAddress(text)).toBe(false)
	);
});

describe('the board people you do not know get', () => {
	it('keeps its characters and loses their pictures and links', () => {
		const board = JSON.stringify({
			saved: {
				script: {
					meta: { name: 'Mine', logo: 'https://example.com/logo.png' },
					characters: [
						{ id: 'owl', name: 'Owl', image: ['data:image/png;base64,AAAA', 'https://a.b/c.png'] },
						{ id: 'cat', name: 'Cat', image: 'data:image/png;base64,AAAA', ability: '' }
					]
				},
				seats: 8
			},
			layout: null
		});
		expect(JSON.parse(publicBoard(board)!)).toEqual({
			saved: {
				script: {
					meta: { name: 'Mine' },
					characters: [
						{ id: 'owl', name: 'Owl', image: [] },
						{ id: 'cat', name: 'Cat', ability: '' }
					]
				},
				seats: 8
			},
			layout: null
		});
	});
	it.each([
		'//evil.info/a.png',
		'https:/evil.info/a.png',
		'/\\evil.info/a.png',
		'/../a.png',
		' //evil.info/a',
		'javascript:alert(1)',
		'blob:abc'
	])('never loads "%s", as a picture or anything else', (address) => {
		const board = { image: address, logo: [address], icon: { good: address }, sound: address };
		expect(JSON.parse(publicBoard(JSON.stringify(board))!)).toEqual({ logo: [], icon: {} });
	});
	it('drops an address under a name it does not know', () => {
		const board = JSON.stringify({ later: '//evil.info/a.png', next: 'https:/evil.info/a' });
		expect(JSON.parse(publicBoard(board)!)).toEqual({});
	});
	it('leaves nothing that joins into another address', () => {
		const board = JSON.stringify({ name: 'evil.cdata:x om/a', note: 'www.x.com.evil.data:,a com' });
		const left = JSON.parse(publicBoard(board)!) as Record<string, string>;
		expect(holdsAddress(...Object.values(left))).toBe(false);
	});
	it("keeps the app's own pictures", () => {
		const board = { image: '/data/icons/one-night/seer.svg', icon: '💰', logo: 'coin' };
		expect(JSON.parse(publicBoard(JSON.stringify(board))!)).toEqual(board);
	});
	it('is none for what is not a board', () => expect(publicBoard('{')).toBeUndefined());
});

it("says what a script's own characters are called and do, once each", () => {
	const owl = { id: 'owl', name: 'Owl', ability: 'Rude words' };
	const board = JSON.stringify({ saved: { log: [{ script: { characters: [owl, 'imp'] } }, owl] } });
	expect(ownCharacterWords(board)).toEqual(['Owl: Rude words']);
	expect(ownCharacterWords('{')).toEqual([]);
});
