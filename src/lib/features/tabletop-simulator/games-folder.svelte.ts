/**
 * Tabletop Simulator's own folder, where Steam puts each game a person subscribes to (Trevor,
 * 2027-01-01, picked "Both A and B now"). It is only ever read, on this device. Chrome and Edge
 * can remember which folder it was, so it is chosen once; any other browser is given its files
 * afresh each time. Forget, or clearing the app's data, drops what is remembered.
 */
import { parseRelaxed } from '#lib/core/data/relaxed-json.ts';
import {
	byNewest,
	GAME_LIST_FILE,
	gameNumber,
	GAMES_PATH,
	NAME_BYTES,
	nameInFile,
	readGameNames
} from '#lib/core/tabletop-simulator/own-games.ts';
import { thisSystem } from '#lib/features/downloads/ours.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { idbStore } from '#lib/ui/idb-store.ts';

export interface OwnGame {
	number: string;
	name: string;
	updated: number;
	file: File;
	picture?: () => Promise<File>;
}

/** What Chrome and Edge add to a folder they gave (https://wicg.github.io/file-system-access/). */
interface KeptFolder extends FileSystemDirectoryHandle {
	queryPermission(how: { mode: 'read' }): Promise<PermissionState>;
	requestPermission(how: { mode: 'read' }): Promise<PermissionState>;
}
type Picker = (how: {
	id: string;
	mode: 'read';
	startIn: 'documents';
}) => Promise<FileSystemDirectoryHandle>;

const READ = { mode: 'read' } as const;
const store = idbStore('grim-games-tabletop-folder', 'folder');
const KEPT = 'games';

/** Where the games are, by system (kb.tabletopsimulator.com/getting-started/technical-info/). */
const PLACES = {
	windows: '%USERPROFILE%\\Documents\\My Games\\Tabletop Simulator\\Mods\\Workshop',
	mac: '~/Library/Tabletop Simulator/Mods/Workshop',
	linux: '~/.local/share/Tabletop Simulator/Mods/Workshop'
} as const;
export const gamesPlace = (): string => PLACES[thisSystem()];

/** The browser's own way to choose a folder; Chrome's refuses everything in a Mac's Library. */
function picker(): Picker | undefined {
	if (thisSystem() === 'mac') return undefined;
	const { showDirectoryPicker } = window as { showDirectoryPicker?: Picker };
	return showDirectoryPicker?.bind(window);
}

/** A file by its name, opened only when it is wanted. */
type Files = Map<string, () => Promise<File>>;

/** The folder of games in the one chosen: itself, or the one further down that it holds. */
async function gamesIn(chosen: FileSystemDirectoryHandle): Promise<Files> {
	let folder = chosen;
	const from = (GAMES_PATH as readonly string[]).indexOf(chosen.name) + 1;
	for (const name of GAMES_PATH.slice(from)) {
		try {
			folder = await folder.getDirectoryHandle(name);
		} catch {
			break;
		}
	}
	const files: [string, () => Promise<File>][] = [];
	for await (const [name, entry] of folder.entries())
		if (entry.kind === 'file') files.push([name, () => entry.getFile()]);
	return new Map(files);
}

/** The same, from files a browser lists with the path each has in the chosen folder. */
function gamesAmong(chosen: Iterable<File>): Files {
	const own = `${GAMES_PATH.at(-1)}/`;
	const files = [...chosen].filter((file) => {
		const path = file.webkitRelativePath.slice(0, -file.name.length);
		// The chosen folder's own files, or those of the folder of games somewhere in it.
		return path.endsWith(own) || path.split('/').length <= 2;
	});
	return new Map(files.map((file) => [file.name, () => Promise.resolve(file)]));
}

async function read(files: Files): Promise<OwnGame[]> {
	const listed = await files.get(GAME_LIST_FILE)?.();
	let names = new Map<string, string>();
	if (listed) {
		try {
			names = readGameNames(parseRelaxed(await listed.text()));
		} catch {
			// Its own list is damaged: each game still has its name in its file.
		}
	}
	const games = await Promise.all(
		[...files].map(async ([fileName, open]): Promise<OwnGame | undefined> => {
			const number = gameNumber(fileName);
			if (!number) return undefined;
			try {
				const file = await open();
				const name = names.get(number) ?? nameInFile(await file.slice(0, NAME_BYTES).text());
				const picture = files.get(`${number}.png`);
				return {
					number,
					name: name ?? t('table-import.unnamed'),
					updated: file.lastModified,
					file,
					picture
				};
			} catch {
				// Gone or locked since the folder was listed.
				return undefined;
			}
		})
	);
	return byNewest(games.filter((game) => game !== undefined));
}

/** Runs it, or nothing where the browser keeps nothing. */
async function quietly<T>(run: () => Promise<T>): Promise<T | undefined> {
	try {
		return await run();
	} catch {
		return undefined;
	}
}

let games = $state.raw<OwnGame[]>();
let kept = $state.raw<KeptFolder>();
let busy = $state(false);

async function list(files: Promise<Files> | Files): Promise<number> {
	busy = true;
	try {
		games = await read(await files);
		return games.length;
	} finally {
		busy = false;
	}
}

export const gamesFolder = {
	/** Its games, once it is open. */
	get games(): readonly OwnGame[] | undefined {
		return games;
	},
	get busy(): boolean {
		return busy;
	},
	/** This browser remembers a folder. */
	get remembered(): boolean {
		return kept !== undefined;
	},
	/** Whether `choose` can ask; otherwise a file input has to (`take`). */
	get asks(): boolean {
		return picker() !== undefined;
	},
	/** Opens the remembered folder where the browser lets it without a press. */
	async restore(): Promise<void> {
		if (games || busy || !picker()) return;
		kept = await quietly(() =>
			store.run<KeptFolder | undefined>('readonly', (folder) => folder.get(KEPT))
		);
		if (!kept || (await quietly(() => kept!.queryPermission(READ))) !== 'granted') return;
		// Moved or deleted since: it is chosen again.
		await quietly(() => list(gamesIn(kept!)));
	},
	/**
	 * From a press: opens the remembered folder, or asks for one (always, with `another`). How many
	 * games it has, or nothing when the person chose none.
	 */
	async choose(another = false): Promise<number | undefined> {
		if (kept && !another && (await quietly(() => kept!.requestPermission(READ))) === 'granted') {
			const found = await quietly(() => list(gamesIn(kept!)));
			if (found !== undefined) return found;
		}
		let chosen: FileSystemDirectoryHandle;
		try {
			chosen = await picker()!({ id: 'tabletop-simulator', mode: 'read', startIn: 'documents' });
		} catch (e) {
			if (e instanceof DOMException && e.name === 'AbortError') return undefined;
			throw e;
		}
		const found = await list(gamesIn(chosen));
		if (found) {
			kept = chosen as KeptFolder;
			await quietly(() => store.run('readwrite', (folder) => folder.put(chosen, KEPT)));
		}
		return found;
	},
	/** The files a file input gave, from a browser that can't be asked for a folder. */
	take: (files: Iterable<File>): Promise<number> => list(gamesAmong(files)),
	async forget(): Promise<void> {
		games = undefined;
		kept = undefined;
		await quietly(() => store.run('readwrite', (folder) => folder.delete(KEPT)));
	}
};
