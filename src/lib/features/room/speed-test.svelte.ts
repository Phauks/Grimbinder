/**
 * Test speed in Game info: this device's download, then its upload (measure-speed.ts, which
 * downloads when it is first pressed). Only when pressed, never by itself.
 */
export class SpeedTest {
	/** In Mbps; none until tested. */
	download = $state<number>();
	upload = $state<number>();
	/** Which way is being tested now. */
	running = $state<'download' | 'upload'>();
	/** The last test didn't finish: no connection, or too many of them. */
	failed = $state(false);

	async run(): Promise<void> {
		if (this.running) return;
		this.failed = false;
		this.download = this.upload = undefined;
		this.running = 'download';
		try {
			const { measureSpeed } = await import('./measure-speed.ts');
			await measureSpeed(
				(speed) => {
					this.download = speed;
					this.running = 'upload';
				},
				(speed) => (this.upload = speed)
			);
		} catch {
			this.failed = true;
		} finally {
			this.running = undefined;
		}
	}
}

/** This device's: what it measured stays until the next test, whatever screen it is on. */
export const speedTest = new SpeedTest();
