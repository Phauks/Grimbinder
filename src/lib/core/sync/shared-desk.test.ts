import { describe, expect, it } from 'vitest';
import {
	deskChange,
	SharedDesk,
	withDeskChange,
	type DeskChange,
	type DeskValue
} from './shared-desk.ts';

describe('a change to a desk', () => {
	it('says only what changed, and makes it', () => {
		const before = { a: 1, b: [1], c: 3 };
		const after = { b: [1], c: 4, d: 5 };
		const change = deskChange(before, after)!;
		expect(change).toEqual({ a: null, c: 4, d: 5 });
		expect(withDeskChange(before, change)).toEqual(after);
		expect(deskChange(after, { d: 5, c: 4, b: [1] })).toBeUndefined();
	});
});

/** A room with devices whose messages take a while, and may each be held up. */
function table(devices: number) {
	let kept: DeskValue = {};
	const all = Array.from({ length: devices }, () => {
		const toRoom: DeskChange[] = [];
		const fromRoom: { change: DeskChange; own: boolean }[] = [];
		const desk = new SharedDesk((_part, change) => (toRoom.push(change), true));
		return { desk, toRoom, fromRoom, mine: {} as DeskValue };
	});
	type Device = (typeof all)[number];
	const change = (device: Device, mine: DeskValue) => {
		device.mine = mine;
		device.desk.changed('night', mine);
	};
	const roomHears = (device: Device) => {
		const sent = device.toRoom.shift();
		if (!sent) return;
		kept = withDeskChange(kept, sent);
		for (const other of all) other.fromRoom.push({ change: sent, own: other === device });
	};
	const deviceHears = (device: Device) => {
		const heard = device.fromRoom.shift();
		if (!heard) return;
		const next = device.desk.hear('night', heard.change, heard.own, device.mine);
		if (next) change(device, next);
	};
	const settle = () => {
		while (all.some((d) => d.toRoom.length || d.fromRoom.length))
			for (const device of all) {
				roomHears(device);
				deviceHears(device);
			}
	};
	return { all, change, roomHears, deviceHears, settle, kept: () => kept };
}

describe('devices sharing a desk', () => {
	it('keeps both ticks made at the same moment', () => {
		const { all, change, settle, kept } = table(2);
		change(all[0], { a: true });
		change(all[1], { b: true });
		settle();
		expect(kept()).toEqual({ a: true, b: true });
		for (const { mine } of all) expect(mine).toEqual({ a: true, b: true });
	});

	it('loses no tick and ends the same everywhere, however the messages fall', () => {
		let seed = 7;
		const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
		for (let round = 0; round < 200; round++) {
			const { all, change, roomHears, deviceHears, settle, kept } = table(3);
			const ticked: string[] = [];
			for (let step = 0; step < 25; step++) {
				const device = all[random(3)];
				if (random(3) === 0) {
					ticked.push(`t${step}`);
					// And one entry they all change, such as where a seat is.
					change(device, { ...device.mine, [`t${step}`]: true, seat: step });
				} else if (random(2)) roomHears(device);
				else deviceHears(device);
			}
			settle();
			for (const { mine } of all) expect(deskChange(mine, kept())).toBeUndefined();
			expect(
				Object.keys(kept())
					.filter((key) => key !== 'seat')
					.sort()
			).toEqual(ticked.sort());
		}
	});

	it('takes the room’s the first time, and sends what was done while away', () => {
		const sent: DeskChange[] = [];
		let online = true;
		const desk = new SharedDesk((_part, change) => online && !!sent.push(change));
		expect(desk.catchUp('night', { a: true }, { old: true })).toEqual({ a: true });
		// This one was on its way as the line dropped.
		desk.changed('night', { a: true, b: true });
		online = false;
		desk.changed('night', { b: true, c: true });
		online = true;
		expect(desk.catchUp('night', { a: true, d: true }, { b: true, c: true })).toEqual({
			b: true,
			c: true,
			d: true
		});
		expect(sent).toEqual([{ b: true }, { a: null, b: true, c: true }]);
	});
});
