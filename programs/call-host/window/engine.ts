/** What Tauri puts on the page (`withGlobalTauri` in ../app/tauri.conf.json). */
interface Tauri {
	core: { invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T> };
	event: { listen: (name: string, on: (event: { payload: string }) => void) => Promise<unknown> };
}

const tauri = (): Tauri => (window as unknown as { __TAURI__: Tauri }).__TAURI__;

/** Calls `hear` with every line of the engine's: first the ones it said before this page opened. */
export async function engineLines(hear: (line: string) => void): Promise<void> {
	await tauri().event.listen('engine', ({ payload }) => hear(payload));
	for (const line of await tauri().core.invoke<string[]>('said')) hear(line);
}

export function tellEngine(what: 'stop' | 'awake', on = false): void {
	void tauri().core.invoke('tell', { what, on });
}
