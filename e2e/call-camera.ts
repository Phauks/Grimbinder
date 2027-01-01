import { expect, type Page } from '@playwright/test';
import { joinCall, withCallService } from './call-service.ts';
import { chooseScript, toBoard } from './new-game.ts';
import { openPane } from './players.ts';

/** A game's board, in its call with the camera on, with the voice and video set-up open. */
export async function openCamera(page: Page) {
	await page.addInitScript(() => {
		const devices = navigator.mediaDevices;
		const open = devices.getUserMedia.bind(devices);
		const cameras: MediaStreamTrack[] = [];
		devices.getUserMedia = async (wanted) => {
			const stream = await open(wanted);
			cameras.push(...stream.getVideoTracks());
			return stream;
		};
		Object.assign(window, { cameras });
	});
	await withCallService(page);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await page.goto(board);
	let session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Voice', { exact: true }).tap();
	await joinCall(page);
	session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Video', { exact: true }).tap();
	await session.getByRole('button', { name: /^Microphone and camera/ }).tap();
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	await setup.getByRole('button', { name: /camera on/i }).tap();
	await expect(setup.getByRole('button', { name: /camera off/i })).toBeVisible();
	return setup;
}

/** What finds a person or face is 14 MB to load, which takes a busy machine more than a moment. */
export const FINDER_LOADED = { timeout: 30_000 };

/** Whether each camera this page has opened still runs. */
export const openedCameras = (page: Page) =>
	page.evaluate(() =>
		(window as unknown as { cameras: MediaStreamTrack[] }).cameras.map((c) => c.readyState)
	);
