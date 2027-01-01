import { expect, test, type Page } from '@playwright/test';
import { chromiumPath } from '../scripts/lib/chromium-path.ts';
import { FINDER_LOADED, openCamera, openedCameras } from './call-camera.ts';
import { openPane } from './players.ts';

/**
 * Keep my face in the middle (M234). The camera here is a drawn face that sits to one side and can
 * be moved, which the face finder takes for a real one; the service worker is off so the test can
 * see, and stop, what is downloaded.
 */
test.use({
	channel: 'chromium',
	serviceWorkers: 'block',
	launchOptions: { executablePath: chromiumPath(), args: ['--use-fake-device-for-media-stream'] }
});

/** A plain face and shoulders, 100 from its middle to its chin. Its lips are the only red. */
const FACE = `<path d="M-60 95h120v60h-120z" fill="#d9a57c"/>
<path d="M-190 330c0-150 60-190 190-190s190 40 190 190z" fill="#4a6a8a"/>
<ellipse rx="78" ry="105" fill="#d9a57c"/>
<path d="M-84-10c-10-130 178-130 168 0-14-50-40-66-84-66s-70 16-84 66z" fill="#3b2418"/>
<ellipse cx="-31" cy="-12" rx="16" ry="9" fill="#fff"/><ellipse cx="31" cy="-12" rx="16" ry="9" fill="#fff"/>
<circle cx="-31" cy="-12" r="8" fill="#22150f"/><circle cx="31" cy="-12" r="8" fill="#22150f"/>
<path d="M-50-34q19-12 38-2M50-34q-19-12-38-2" stroke="#3b2418" stroke-width="7" fill="none"/>
<path d="M-6-8q-8 34-12 38q18 12 36 0q-4-4-12-38" fill="#b98a66"/>
<path d="M-28 56q28 22 56 0q-28-10-56 0z" fill="#e00000"/>`;

/**
 * Puts the drawn face where the camera would be: `faceAt` says where its middle is across. The left
 * edge of the room is blue, so a picture shows whether it reaches that far.
 */
async function drawnCamera(page: Page): Promise<void> {
	await page.addInitScript((face) => {
		const at = Object.assign(window, { faceAt: 0.75 });
		const devices = navigator.mediaDevices;
		const open = devices.getUserMedia.bind(devices);
		devices.getUserMedia = async (wanted) => {
			const stream = await open({ ...wanted, video: false, audio: true });
			if (!wanted?.video) return stream;
			const { width, height } = wanted.video as {
				width: { ideal: number };
				height: { ideal: number };
			};
			const canvas = Object.assign(document.createElement('canvas'), {
				width: width.ideal,
				height: height.ideal
			});
			const picture = new Image();
			const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 400 540" width="400" height="540">${face}</svg>`;
			picture.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
			await picture.decode();
			const context = canvas.getContext('2d')!;
			const size = canvas.height / 900;
			const draw = () => {
				context.fillStyle = '#7d8b88';
				context.fillRect(0, 0, canvas.width, canvas.height);
				context.fillStyle = '#0000e0';
				context.fillRect(0, 0, canvas.width * 0.08, canvas.height);
				const left = canvas.width * at.faceAt - 200 * size;
				context.drawImage(picture, left, canvas.height * 0.3, 400 * size, 540 * size);
			};
			draw();
			setInterval(draw, 50);
			if (!wanted.audio) for (const track of stream.getAudioTracks()) track.stop();
			return new MediaStream([
				...(wanted.audio ? stream.getAudioTracks() : []),
				...canvas.captureStream().getVideoTracks()
			]);
		};
	}, FACE);
}

/**
 * Where the lips are across the picture this device sends, how much of it they fill, and whether
 * the room's left edge is in it.
 */
function lips(page: Page): Promise<{ across: number; share: number; leftEdge: boolean }> {
	return page.evaluate(async () => {
		const shown = [...document.querySelectorAll('video')].find(
			(v) => (v.srcObject as MediaStream | null)?.getVideoTracks().length
		);
		if (!shown) return { across: -1, share: 0, leftEdge: false };
		// Its own element: a face behind a dialog is paused.
		const video = Object.assign(document.createElement('video'), {
			muted: true,
			srcObject: shown.srcObject
		});
		await video.play();
		await new Promise((resolve) => setTimeout(resolve, 200));
		const { videoWidth: width, videoHeight: height } = video;
		const context = Object.assign(document.createElement('canvas'), { width, height }).getContext(
			'2d'
		)!;
		context.drawImage(video, 0, 0);
		const { data } = context.getImageData(0, 0, width, height);
		let [red, sum] = [0, 0];
		for (let i = 0; i < data.length; i += 4)
			if (data[i] > 180 && data[i + 1] < 60 && data[i + 2] < 60) {
				red++;
				sum += (i / 4) % width;
			}
		const [r, g, b] = data.subarray(0, 3);
		return {
			across: sum / red / width,
			share: red / (width * height),
			leftEdge: b > 150 && r < 60 && g < 60
		};
	});
}

const across = async (page: Page) => (await lips(page)).across;

test('Keep my face in the middle zooms in on a face at the side, follows it, and stays on', async ({
	page,
	context
}) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	const fetched: string[] = [];
	context.on('request', (request) => fetched.push(request.url()));
	await drawnCamera(page);
	const setup = await openCamera(page);
	await expect.poll(() => across(page)).toBeCloseTo(0.75, 1);
	const before = await lips(page);
	// Nothing of it is downloaded until it is asked for.
	expect(fetched.filter((url) => /tflite|vision_wasm/.test(url))).toEqual([]);

	const centre = setup.getByRole('checkbox', { name: 'Keep my face in the middle' });
	await setup.getByText('Keep my face in the middle', { exact: true }).tap();
	await expect(centre).toBeChecked();
	const middle = async () => Math.abs((await across(page)) - 0.5);
	await expect.poll(middle, FINDER_LOADED).toBeLessThan(0.06);
	const near = await lips(page);
	expect(near.share).toBeGreaterThan(before.share * 1.5);
	expect(near.leftEdge).toBe(false);
	await expect(setup.getByTestId('call-problem')).toHaveText('');

	// They move to the other side. The picture can be there before the first look at it, so what
	// shows that it moved is the edge now in it, not the lips being off to one side for a moment.
	await page.evaluate(() => Object.assign(window, { faceAt: 0.3 }));
	await expect.poll(async () => (await lips(page)).leftEdge, FINDER_LOADED).toBe(true);
	await expect.poll(middle, FINDER_LOADED).toBeLessThan(0.06);

	// The camera itself goes with the picture made of it: its light goes out.
	await setup.getByRole('button', { name: /camera off/i }).tap();
	await expect.poll(async () => (await openedCameras(page)).every((s) => s === 'ended')).toBe(true);

	await page.reload();
	const session = await openPane(page, 'Call');
	await session.getByRole('button', { name: /^Microphone and camera/ }).tap();
	await expect(centre).toBeChecked();
});

test('a face finder that can’t load sends the whole picture and says so', async ({
	page,
	context
}) => {
	test.setTimeout(90_000);
	await context.grantPermissions(['microphone', 'camera']);
	await drawnCamera(page);
	const setup = await openCamera(page);
	// Only now: a routed context has no HTTP cache, and a busy machine loads the app slowly.
	await context.route('**/face/*.tflite', (route) => route.abort());
	await setup.getByText('Keep my face in the middle', { exact: true }).tap();
	await expect(setup.getByTestId('call-problem')).toHaveText(
		'Couldn’t follow your face, so your whole picture is shown.',
		FINDER_LOADED
	);
	expect(await across(page)).toBeCloseTo(0.75, 1);
});
