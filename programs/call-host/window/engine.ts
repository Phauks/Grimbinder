/** What the app's own side answers here (programs/app/native/src/carry.rs, capabilities/call.json). */
interface Tauri {
	invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;
}

const ask = <T>(command: string, args?: Record<string, unknown>): Promise<T> =>
	(window as unknown as { __TAURI_INTERNALS__: Tauri }).__TAURI_INTERNALS__.invoke<T>(
		`plugin:saloon|${command}`,
		args
	);

/**
 * Calls `hear` with the engine's last word of each kind, every second, as it says its figures, and
 * `wonder` with what a link asks for.
 */
export function engineLines(
	hear: (line: string) => void,
	wonder: (question: Question | null) => void
): void {
	const read = async () => {
		wonder(await ask<Question | null>('carry_asks'));
		for (const line of await ask<string[]>('carry_said')) hear(line);
	};
	void read();
	setInterval(() => void read(), 1000);
}

/** What a link asks for, until this window has an answer (programs/app/native/src/links.rs). */
export interface Question {
	id: number;
	code: string;
	/** Another call runs here, and this one would take its place. */
	instead: boolean;
}
export const sayYes = (id: number): Promise<void> => ask('carry_yes', { id });
/** Closes the window too, unless it shows a call from before. */
export const sayNo = (): Promise<void> => ask('carry_no');

export const stopCall = (): Promise<void> => ask('carry_stop');
export const keepAwake = (on: boolean): Promise<void> => ask('carry_awake', { on });
