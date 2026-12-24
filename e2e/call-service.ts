import { expect, type Page } from '@playwright/test';

/** What a phone sends to join a call: its offer, and what each track in it is. */
export interface CallJoin {
	sdp: string;
	tracks: { mid: string; name: string; kind: string; idle?: true }[];
}

/** The room as a server with a call service: `page` can join, and is told it has. */
export async function withCallService(
	page: Page,
	onJoin?: (join: CallJoin) => void
): Promise<void> {
	await page.routeWebSocket(/\/api\/room/, (phone) => {
		const room = phone.connectToServer();
		// The room says so to every message of a call; a call service answers each `voice-ready`.
		let asked = 0;
		room.onMessage((data) => {
			const { type } = JSON.parse(String(data)) as { type: string };
			if (type === 'voice-unavailable') {
				if (asked === 0) return;
				asked--;
				phone.send(JSON.stringify({ type: 'voice-ice', iceServers: [] }));
			} else if (type !== 'voice-error') phone.send(data);
		});
		phone.onMessage((data) => {
			const message = JSON.parse(String(data)) as { type: string } & CallJoin;
			if (message.type === 'voice-ready') asked++;
			if (message.type === 'voice-join') {
				onJoin?.(message);
				phone.send(JSON.stringify({ type: 'voice-joined' }));
			} else room.send(data);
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

/** The Call view of the Room or a table game: under Players on a phone, on the rail beside the table. */
export async function toRoomCall(page: Page): Promise<void> {
	const call = page.getByRole('tab', { name: /^Call/ });
	if (!(await call.count()))
		await page
			.getByRole('tab', { name: /^Players/ })
			.first()
			.tap();
	await call.tap();
}

/** Whoever runs the Room turns its voice and video on, which start off, and goes back to it. */
export async function startRoomCall(page: Page): Promise<void> {
	await toRoomCall(page);
	const switches = page.getByTestId('call-switch');
	for (const name of ['Voice', 'Video']) {
		await expect(switches.getByRole('checkbox', { name, exact: true })).not.toBeChecked();
		await switches.getByText(name, { exact: true }).tap();
		await expect(switches.getByRole('checkbox', { name, exact: true })).toBeChecked();
	}
	// A phone's Players opens on the view it was left on: its list, as before.
	await page
		.getByRole('tab', { name: /^Players/ })
		.first()
		.tap();
	await page
		.getByRole('tab', { name: /^(Table|Room)$/ })
		.first()
		.tap();
}
