/**
 * The connectors added on this device, as Library items (Trevor, 2026-12-18). They stay in their
 * own store (features/scripts), which Search's Sources offers; the Library lists them with
 * folders and tags kept under `connector:<item>`.
 */
import { foldForSearch } from '#lib/core/text/fold.ts';
import {
	libraryConnectors,
	type LibraryConnector
} from '#lib/features/scripts/library-connectors.svelte.ts';
import { connectorKey, type LibraryItem } from './library-items.ts';

export interface ConnectorItem extends LibraryItem {
	kind: 'connector';
	/** One muted line under the name: the site it reads. */
	sub: string;
}

const PREFIX = 'connector:';

/** The site a connector's list comes from. */
export const connectorSite = ({ file }: LibraryConnector): string => new URL(file.url).hostname;

/** Every connector in this device's Library. */
export function connectorItems(): ConnectorItem[] {
	return libraryConnectors.list.map((connector) => ({
		key: connectorKey(connector.item),
		kind: 'connector',
		name: connector.file.name,
		haystack: foldForSearch(`${connector.file.name} ${connectorSite(connector)}`),
		sub: connectorSite(connector)
	}));
}

/** The connector behind a Library key, while it is still on this device. */
export function connectorAt(key: string | undefined): LibraryConnector | undefined {
	return key?.startsWith(PREFIX) ? libraryConnectors.get(key.slice(PREFIX.length)) : undefined;
}
