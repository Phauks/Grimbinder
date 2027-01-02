import { describe, expect, it } from 'vitest';
import { bookLink, MAX_BOOKS, readBook, readBooks, readShownPage } from './books.ts';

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

	it('may be a file the room keeps, in parts, but never in a file of a table', () => {
		const parts = ['a'.repeat(64), 'b'.repeat(64)];
		const file = { parts };
		expect(readBook({ file: { parts, size: 7 } }, 'ours')).toEqual({ id: 'ours', file });
		expect(readBook({ link: LINK, file }, 'ours')).toEqual({ id: 'ours', link: LINK });
		for (const bad of [[], ['../x'], [7], Array(26).fill(parts[0]), 'a'.repeat(64)])
			expect(readBook({ file: { parts: bad } }, 'ours')).toBeUndefined();
		expect(readBooks([{ file }, { link: LINK }], () => 'ours')).toEqual([
			{ id: 'ours', link: LINK }
		]);
	});

	it('shows a page of a book that is there', () => {
		const books = [{ id: 'ours', link: LINK }];
		expect(readShownPage({ book: 'ours', page: 5, more: 1 }, books)).toEqual({
			book: 'ours',
			page: 5
		});
		for (const bad of [null, {}, { book: 'other', page: 5 }, { book: 'ours', page: 0 }])
			expect(readShownPage(bad, books)).toBeUndefined();
	});
});
