import { describe, expect, it } from 'vitest';
import { bookLink, MAX_BOOKS, readBook, readBooks } from './books.ts';

const LINK = 'https://books.example/rules.pdf';

describe('the rulebooks on a table', () => {
	it('takes only an https link, with no name or password in it', () => {
		expect(bookLink(` ${LINK} `)).toBe(LINK);
		for (const bad of [
			'http://books.example/rules.pdf',
			'javascript:alert(1)',
			'data:application/pdf;base64,AA',
			'https://me:secret@books.example/rules.pdf',
			`https://books.example/${'a'.repeat(1000)}`,
			'rules.pdf',
			7
		])
			expect(bookLink(bad)).toBeUndefined();
	});

	it('keeps its name and the page it is left open at, and nothing else', () => {
		const raw = { name: ' Rules ', link: LINK, page: 4, id: 'theirs', html: '<b>' };
		expect(readBook(raw, 'ours')).toEqual({ id: 'ours', name: 'Rules', link: LINK, page: 4 });
		expect(readBook({ link: LINK, page: 1.5, name: '' }, 'ours')).toEqual({
			id: 'ours',
			link: LINK
		});
		expect(readBook({ name: 'Rules' }, 'ours')).toBeUndefined();
	});

	it('reads each file once, and no more than a table holds', () => {
		let n = 0;
		const id = () => `b${++n}`;
		const many = Array.from({ length: 200 }, (_, i) => ({ link: `${LINK}?${i}` }));
		expect(readBooks([{ link: LINK, name: 'A' }, { link: LINK }, 'x'], id)).toEqual([
			{ id: 'b1', name: 'A', link: LINK }
		]);
		expect(readBooks(many, id)).toHaveLength(MAX_BOOKS);
		expect(readBooks(undefined, id)).toEqual([]);
	});
});
