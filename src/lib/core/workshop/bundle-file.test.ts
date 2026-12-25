import { describe, expect, it } from 'vitest';
import {
	MAX_BUNDLE_ITEMS,
	MAX_BUNDLE_SCRIPTS,
	needsMatchBundle,
	readBundleFile
} from './bundle-file.ts';

const item = (n: number, kind = 'script') => ({
	id: `item${String(n).padStart(6, '0')}`,
	kind,
	name: `Item ${n}`
});
const file = { id: 'starter', name: 'Starter night', items: [item(1), item(2, 'game-mode')] };

describe('a collection of Workshop items', () => {
	it('reads its name and items, and nothing else', () => {
		const read = readBundleFile({ ...file, extra: 'x' });
		expect(read).toEqual({ ok: true, file });
	});

	it('refuses an item twice, another collection inside it, and too many items', () => {
		expect(readBundleFile({ ...file, items: [item(1), item(1)] })).toMatchObject({
			ok: false,
			where: 'items'
		});
		expect(readBundleFile({ ...file, items: [item(1), item(2, 'bundle')] })).toMatchObject({
			ok: false,
			where: 'items[1]'
		});
		const many = Array.from({ length: MAX_BUNDLE_ITEMS + 1 }, (_, n) => item(n));
		expect(readBundleFile({ ...file, items: many })).toMatchObject({ ok: false, where: 'items' });
	});

	it('refuses a missing name or id', () => {
		expect(readBundleFile({ ...file, name: ' ' })).toMatchObject({ ok: false, where: 'name' });
		expect(readBundleFile({ ...file, id: '' })).toMatchObject({ ok: false, where: 'id' });
	});

	it('lists scripts on other sites by name, author and link', () => {
		const scripts = [
			{ name: 'Boozling', link: 'https://example.com/script/1', author: 'Lau', note: 'Winner' },
			{ name: 'One Bad Day', link: 'https://example.com/script/2' }
		];
		const read = readBundleFile({
			...file,
			scripts: [
				{ ...scripts[0], json: ['cardcounter'] },
				{ ...scripts[1], author: '' }
			]
		});
		expect(read).toEqual({ ok: true, file: { ...file, scripts } });
		expect(readBundleFile({ ...file, scripts: [] })).toEqual({ ok: true, file });
	});

	it('refuses a script whose link is not a plain https address, or is there twice', () => {
		const script = (link: unknown) => ({ name: 'A script', link });
		for (const link of [
			undefined,
			'example.com/1',
			'http://example.com/1',
			'javascript:alert(1)',
			'https://ana:word@example.com/1'
		]) {
			expect(readBundleFile({ ...file, scripts: [script(link)] })).toMatchObject({
				ok: false,
				where: 'scripts[0]'
			});
		}
		const same = script('https://example.com/1');
		expect(readBundleFile({ ...file, scripts: [same, same] })).toMatchObject({
			ok: false,
			where: 'scripts'
		});
		const many = Array.from({ length: MAX_BUNDLE_SCRIPTS + 1 }, (_, n) =>
			script(`https://example.com/${n}`)
		);
		expect(readBundleFile({ ...file, scripts: many })).toMatchObject({
			ok: false,
			where: 'scripts'
		});
	});

	it('is published needing just what it holds', () => {
		expect(needsMatchBundle([item(1).id, item(2).id], file)).toBe(true);
		expect(needsMatchBundle([item(1).id], file)).toBe(false);
		expect(needsMatchBundle([item(1).id, item(3).id], file)).toBe(false);
	});
});
