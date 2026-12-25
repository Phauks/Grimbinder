import { expect, it } from 'vitest';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { forgetItem, knownItem, rememberItems } from './known-items.ts';

const item = (id: string, access: WorkshopItem['access'] = 'everyone') =>
	({ id, name: id, access }) as WorkshopItem;

it('knows the items a list brought, until one is gone', () => {
	const list = [item('a'), item('b')];
	expect(rememberItems(list)).toBe(list);
	expect(knownItem('a')).toBe(list[0]);
	forgetItem('a');
	expect(knownItem('a')).toBeUndefined();
	expect(knownItem('b')).toBe(list[1]);
});

it('never keeps one that only some people may see', () => {
	rememberItems([item('c')]);
	rememberItems([item('c', 'people')]);
	expect(knownItem('c')).toBeUndefined();
});
