/**
 * Connectors in the Library (Trevor, 2026-12-18): ones added from the Workshop, each another
 * site's list of scripts, listed in Search's Sources under Connectors and turned on or off
 * there. Their lists come through our server
 * (`worker/workshop-connector.ts`), which reads only the link the published connector holds,
 * and each script is checked like any other before it is listed.
 */
import {
	readConnectorFile,
	type ConnectorFile,
	type ConnectorScript
} from '#lib/core/connectors/connector-file.ts';
import { fetchConnectorScripts } from '#lib/features/workshop/workshop-api.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export interface LibraryConnector {
	/** The Workshop item it came from: its list is read through it. */
	item: string;
	version: number;
	file: ConnectorFile;
	/** Searched in Search, as the Sources menu left it. */
	on: boolean;
}

export const CONNECTORS_KEY = 'grim-games:connectors:library:v1';

/** A connector as stored or synced, or undefined when it isn't one. */
export function parseConnector(raw: unknown): LibraryConnector | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { item, version, file, on } = raw as Record<string, unknown>;
	const read = readConnectorFile(file);
	return typeof item === 'string' && Number.isInteger(version) && read.ok
		? { item, version: version as number, file: read.file, on: on !== false }
		: undefined;
}

function read(): LibraryConnector[] {
	const stored = readStored(CONNECTORS_KEY);
	return Array.isArray(stored)
		? stored.map(parseConnector).filter((connector) => connector !== undefined)
		: [];
}

type ListState =
	{ status: 'loading' } | { status: 'done'; scripts: ConnectorScript[] } | { status: 'failed' };

let list = $state.raw<LibraryConnector[]>(read());
/** Each connector's list this visit, by item and version. */
let lists = $state.raw<Record<string, ListState>>({});

function keep(next: LibraryConnector[]) {
	list = next;
	// Storage blocked: it is still offered until the app closes.
	writeStored(CONNECTORS_KEY, list);
}

const listKey = (c: LibraryConnector) => `${c.item}:${c.version}`;

export const libraryConnectors = {
	get list(): readonly LibraryConnector[] {
		return list;
	},
	/** The connectors turned on in Search. */
	get on(): readonly LibraryConnector[] {
		return list.filter((c) => c.on);
	},
	get(item: string): LibraryConnector | undefined {
		return list.find((c) => c.item === item);
	},
	/** Keeps a connector from the Workshop, in place of an older version of it; its item id. */
	save(item: string, version: number, file: ConnectorFile): string {
		const at = list.findIndex((c) => c.item === item);
		const next = { item, version, file, on: at < 0 ? true : list[at].on };
		keep(at < 0 ? [...list, next] : list.with(at, next));
		return item;
	},
	/** Shows the account's connectors (library-items-sync.svelte.ts). */
	show(connectors: LibraryConnector[]): void {
		keep(connectors);
	},
	remove(item: string): void {
		keep(list.filter((c) => c.item !== item));
	},
	setOn(items: readonly string[], on: boolean): void {
		keep(list.map((c) => (items.includes(c.item) ? { ...c, on } : c)));
	},
	/** A connector's list as far as it has come this visit. */
	state(connector: LibraryConnector): ListState {
		return lists[listKey(connector)] ?? { status: 'loading' };
	},
	/** Asks for a connector's list once a visit; a failed one is asked again next visit. */
	async load(connector: LibraryConnector): Promise<void> {
		const key = listKey(connector);
		if (lists[key]) return;
		lists = { ...lists, [key]: { status: 'loading' } };
		try {
			const { scripts } = await fetchConnectorScripts(connector.item, connector.version);
			lists = { ...lists, [key]: { status: 'done', scripts } };
		} catch {
			lists = { ...lists, [key]: { status: 'failed' } };
		}
	}
};
