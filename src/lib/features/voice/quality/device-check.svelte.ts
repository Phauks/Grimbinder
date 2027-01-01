/**
 * Video quality in the Call view: what this device can do for a call, tested only when someone
 * presses Test, one part after the other so none slows the next. What was found stays until the
 * next test, whatever screen it is on.
 */
import type { DeviceFound, DevicePart } from '#lib/core/sync/device-quality.ts';
import { speedTest } from '#lib/features/room/speed-test.svelte.ts';

class DeviceCheck {
	#own = $state.raw<Pick<DeviceFound, 'camera' | 'processor'>>({});
	/** The part being tested now. */
	running = $state<DevicePart>();

	/** The speeds are Test speed's in Game info: one connection, one answer. */
	readonly found: DeviceFound = $derived({
		...this.#own,
		upload: speedTest.upload,
		download: speedTest.download
	});

	/** False when the connection couldn't be tested. */
	async run(camera: MediaStreamTrack | undefined, device: string | undefined): Promise<boolean> {
		if (this.running) return true;
		this.#own = {};
		this.running = 'camera';
		let close = () => {};
		try {
			const { measureCamera, measureProcessor } = await import('./measure-device.ts');
			const found = await measureCamera(camera, device);
			close = found.close;
			this.#own = { camera: found.lines };
			this.running = 'processor';
			this.#own = { ...this.#own, processor: await measureProcessor() };
			close();
			this.running = 'download';
			await speedTest.run();
			return !speedTest.failed;
		} catch {
			return false;
		} finally {
			close();
			this.running = undefined;
		}
	}
}

export const deviceCheck = new DeviceCheck();
