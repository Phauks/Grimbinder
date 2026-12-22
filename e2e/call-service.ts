import type { Page } from '@playwright/test';

/** The room as a server with a call service: `page` can join, and is told it has. */
export async function withCallService(page: Page): Promise<void> {
	await page.routeWebSocket(/\/api\/room/, (phone) => {
		const room = phone.connectToServer();
		room.onMessage((data) => {
			const { type } = JSON.parse(String(data)) as { type: string };
			if (type === 'voice-unavailable')
				phone.send(JSON.stringify({ type: 'voice-ice', iceServers: [] }));
			else if (type !== 'voice-error') phone.send(data);
		});
		phone.onMessage((data) => {
			const { type } = JSON.parse(String(data)) as { type: string };
			if (type === 'voice-join') phone.send(JSON.stringify({ type: 'voice-joined' }));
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
}
