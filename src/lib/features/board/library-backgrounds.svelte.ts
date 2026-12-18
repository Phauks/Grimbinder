/**
 * Backgrounds in the Library (Trevor, 2026-12-18): ones downloaded from the Workshop, each one
 * of the app's own scenes with its settings, offered beside the built-in ones wherever a board
 * background is chosen. Kept on this device only.
 */
import {
	readBackgroundFile,
	type BackgroundFile,
	type BackgroundScene
} from '#lib/core/backgrounds/background-file.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:backgrounds:library:v1';

function read(): BackgroundFile[] {
	const stored = readStored(KEY);
	if (!Array.isArray(stored)) return [];
	return stored.flatMap((raw) => {
		const read = readBackgroundFile(raw);
		return read.ok ? [read.file] : [];
	});
}

let list = $state.raw<BackgroundFile[]>(read());

export const libraryBackgrounds = {
	get list(): readonly BackgroundFile[] {
		return list;
	},
	get(id: string): BackgroundFile | undefined {
		return list.find((b) => b.id === id);
	},
	/** Keeps `file`, in place of one with its id; its id. */
	save(file: BackgroundFile): string {
		const at = list.findIndex((b) => b.id === file.id);
		list = at < 0 ? [...list, file] : list.with(at, file);
		// Storage blocked: it is still offered until the app closes.
		writeStored(KEY, list);
		return file.id;
	},
	remove(id: string): void {
		list = list.filter((b) => b.id !== id);
		writeStored(KEY, list);
	}
};

/** Whether `scene` is the scene `choice` shows, settings and all. */
export function sameScene(
	scene: BackgroundScene,
	choice: { kind: string; id?: string; params?: unknown }
): boolean {
	return (
		scene.kind === choice.kind &&
		scene.id === choice.id &&
		JSON.stringify(scene.params) === JSON.stringify(choice.params)
	);
}
