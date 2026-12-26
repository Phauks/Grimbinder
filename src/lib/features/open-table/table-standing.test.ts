import { expect, it } from 'vitest';
import { TableStanding } from './table-standing.ts';

it('asks once and stays while the room says other things before the table is out', () => {
	const standing = new TableStanding();
	expect(standing.next(undefined)).toBe('ask');
	expect(standing.next(undefined)).toBeUndefined();
	expect(standing.next('t1')).toBeUndefined();
	expect(standing.next(undefined)).toBe('leave');
});

it('asks again when the connection went before the table was out', () => {
	const standing = new TableStanding();
	expect(standing.next(undefined)).toBe('ask');
	standing.away();
	expect(standing.next(undefined)).toBe('ask');
});

it('leaves when the table was put away while this device was out of reach', () => {
	const standing = new TableStanding();
	standing.next('t1');
	standing.away();
	expect(standing.next(undefined)).toBe('leave');
});
