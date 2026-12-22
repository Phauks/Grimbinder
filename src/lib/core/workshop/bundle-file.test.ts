import { describe, expect, it } from 'vitest';
import { MAX_BUNDLE_ITEMS, needsMatchBundle, readBundleFile } from './bundle-file.ts';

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

	it('is published needing just what it holds', () => {
		expect(needsMatchBundle([item(1).id, item(2).id], file)).toBe(true);
		expect(needsMatchBundle([item(1).id], file)).toBe(false);
		expect(needsMatchBundle([item(1).id, item(3).id], file)).toBe(false);
	});
});
