import { expect, it } from 'vitest';
import { WORKSHOP_KINDS } from '#lib/core/workshop/workshop.ts';
import { FITS } from './how-it-fits.ts';

it('has every kind of Workshop item in one place', () => {
	expect(Object.values(FITS).flat().sort()).toEqual([...WORKSHOP_KINDS].sort());
});
