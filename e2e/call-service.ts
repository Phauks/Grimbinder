import { expect, type Page } from '@playwright/test';

/**
 * The room as a server with a call service: `page` can join, and is told it has. The waiting
 * room's call (worker/room-waiting.ts) reaches the Storyteller's device wrapped, and is answered
 * the same way. Returns the call messages `page` sends as it sends them, each after which call it
 * was for: `room voice-join`.
 */
export async function withCallService(page: Page): Promise<string[]> {
	const sent: string[] = [];
	await page.routeWebSocket(/\/api\/room/, (phone) => {
		const room = phone.connectToServer();
		const say = (message: object, waiting: boolean) =>
			phone.send(JSON.stringify(waiting ? { type: 'waiting-voice', message } : message));
		const read = (data: string | Buffer) => {
			const whole = JSON.parse(String(data)) as { type: string; message?: { type: string } };
			const waiting = whole.type === 'waiting-voice';
			return { type: waiting ? whole.message!.type : whole.type, waiting };
		};
		room.onMessage((data) => {
			const { type, waiting } = read(data);
			if (type === 'voice-unavailable') say({ type: 'voice-ice', iceServers: [] }, waiting);
			else if (type !== 'voice-error') phone.send(data);
		});
		phone.onMessage((data) => {
			const { type, waiting } = read(data);
			if (type.startsWith('voice-')) sent.push(`${waiting ? 'waiting' : 'room'} ${type}`);
			if (type === 'voice-join') say({ type: 'voice-joined' }, waiting);
			else room.send(data);
		});
	});
	// The microphone the app opened, to see when it lets sound through.
	await page.addInitScript(() => {
		const devices = navigator.mediaDevices;
		const open = devices.getUserMedia.bind(devices);
		devices.getUserMedia = async (wanted) => {
			const stream = await open(wanted);
			Object.assign(window, { mic: stream.getAudioTracks()[0] });
			return stream;
		};
	});
	return sent;
}

/**
 * Joins the call from its set-up, which opens before this device's first one: with no account,
 * saying 13 or over first (Trevor, 2026-12-22: "13 for calls").
 */
export async function joinCall(page: Page): Promise<void> {
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	const join = setup.getByRole('button', { name: 'Join the call' });
	await expect(join).toBeDisabled();
	await setup.getByText('I am 13 or over', { exact: true }).tap();
	await join.tap();
	await expect(setup).toHaveCount(0);
}
