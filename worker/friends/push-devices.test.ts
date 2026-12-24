import { describe, expect, it } from 'vitest';
import { Device, testEnv } from '../testing/client.ts';
import { devicesToPush } from './push-devices.ts';

const address = (id: string) => ({
	endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
	keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) }
});
const notify = (device: Device, id: string) =>
	device.put('/api/friends/push', { on: true, address: address(id), kind: 'invites' });
const told = async (account: string) =>
	(await devicesToPush(testEnv, account)).map(({ endpoint }) => endpoint.split('/').at(-1));

// Trevor, 2026-12-23: several accounts on one device; each keeps its own notifications.
describe('notifications on a device with several accounts', () => {
	it('still reach the account that waits, and stop once it is signed out of there', async () => {
		const phone = new Device();
		const ann = await phone.signIn('push-ann@example.com');
		await notify(phone, 'phone');
		const bob = await phone.signIn('push-bob@example.com');
		await notify(phone, 'phone');
		expect(await told(ann)).toEqual(['phone']);
		expect(await told(bob)).toEqual(['phone']);

		phone.keepCookie(await phone.post('/api/auth/sign-out', { id: ann }));
		expect(await told(ann)).toEqual([]);
		expect(await told(bob)).toEqual(['phone']);
	});

	it('stop on a device signed out of from another', async () => {
		const [phone, laptop] = [new Device(), new Device()];
		const ann = await phone.signIn('push-lost@example.com');
		await notify(phone, 'lost');
		await laptop.signIn('push-lost@example.com');
		await notify(laptop, 'kept');
		expect((await told(ann)).toSorted()).toEqual(['kept', 'lost']);
		await laptop.post('/api/account/sessions/others');
		expect(await told(ann)).toEqual(['kept']);
	});
});
