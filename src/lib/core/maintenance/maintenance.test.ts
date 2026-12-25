import { describe, expect, it } from 'vitest';
import {
	maintenanceAt,
	MAINTENANCE_OVER,
	parseMaintenanceRequest,
	planFrom,
	readMaintenance,
	readPlan,
	tellsMaintenance,
	toHeader,
	type MaintenancePlan,
	type MaintenanceRequest
} from './maintenance.ts';

const MINUTE = 60_000;
const NOW = 1_800_000_000_000;
const asked: MaintenanceRequest = { startsIn: 15, takes: 45, games: 'pause', message: 'Déjà vu' };

describe('the stored plan', () => {
	it('is closed by anything written there, even by hand', () => {
		expect(readPlan(null)).toBeUndefined();
		expect(readPlan(' ')).toBeUndefined();
		for (const text of ['on', '{}', '7', 'null']) {
			expect(readPlan(text)).toEqual({ startsAt: 0, games: 'finish' });
		}
	});

	it('comes back as it was set', () => {
		const plan = planFrom(asked, undefined, NOW);
		expect(plan).toEqual({
			startsAt: NOW + 15 * MINUTE,
			backAt: NOW + 60 * MINUTE,
			games: 'pause',
			message: 'Déjà vu'
		});
		expect(readPlan(JSON.stringify(plan))).toEqual(plan);
	});
});

describe('changing it', () => {
	const before: MaintenancePlan = { startsAt: NOW, backAt: NOW + 45 * MINUTE, games: 'finish' };
	const later = NOW + 40 * MINUTE;

	it('never moves its start, and counts the time it takes from now', () => {
		expect(planFrom({ ...asked, takes: 30, message: '' }, before, later)).toEqual({
			startsAt: NOW,
			backAt: later + 30 * MINUTE,
			games: 'pause'
		});
	});

	it('keeps when it should be back, or stops saying', () => {
		expect(planFrom({ ...asked, takes: 'keep' }, before, later).backAt).toBe(before.backAt);
		expect(planFrom({ ...asked, takes: null }, before, later).backAt).toBeUndefined();
	});
});

describe('what a device is told', () => {
	it('fits in a header, whatever letters the message has', () => {
		const told = maintenanceAt(planFrom(asked, undefined, NOW), NOW + 5 * MINUTE);
		expect(told.startsIn).toBe(10 * MINUTE);
		expect(toHeader(told)).toMatch(/^[\x21-\x7e]+$/);
		expect(readMaintenance(toHeader(told))).toEqual(told);
		expect(readMaintenance(told)).toEqual(told);
	});

	it('is nothing when it is over or makes no sense', () => {
		for (const raw of [MAINTENANCE_OVER, '%', 'on', null, undefined]) {
			expect(readMaintenance(raw)).toBeUndefined();
		}
	});
});

it('is never told by an answer a browser may keep', () => {
	const told = (cache?: string) =>
		tellsMaintenance(new Headers(cache === undefined ? {} : { 'Cache-Control': cache }));
	expect([told(), told('no-store'), told('private, max-age=60')]).toEqual([true, true, false]);
});

it('takes only what the page offers', () => {
	expect(parseMaintenanceRequest(asked)).toEqual(asked);
	for (const wrong of [
		{ startsIn: 7 },
		{ takes: 1 },
		{ takes: undefined },
		{ games: 'end' },
		{ message: 'x'.repeat(301) },
		{ message: undefined }
	]) {
		expect(parseMaintenanceRequest({ ...asked, ...wrong })).toBeUndefined();
	}
	expect(parseMaintenanceRequest(null)).toBeUndefined();
});
