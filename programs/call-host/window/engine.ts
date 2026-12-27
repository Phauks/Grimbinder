/** What the app's own side answers here (programs/app/native/src/carry.rs, capabilities/call.json). */
interface Tauri {
	invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;
}

const ask = <T>(command: string, args?: Record<string, unknown>): Promise<T> =>
	(window as unknown as { __TAURI_INTERNALS__: Tauri }).__TAURI_INTERNALS__.invoke<T>(
		`plugin:saloon|${command}`,
		args
	);

/** Calls `hear` with the engine's last word of each kind, every second, as it says its figures. */
export function engineLines(hear: (line: string) => void): void {
	const read = async () => {
		for (const line of await ask<string[]>('carry_said')) hear(line);
	};
	void read();
	setInterval(() => void read(), 1000);
}

export const stopCall = (): Promise<void> => ask('carry_stop');
export const keepAwake = (on: boolean): Promise<void> => ask('carry_awake', { on });
