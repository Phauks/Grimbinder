/**
 * How the app asks our server for one script on a connector's site: a numbered script's versions
 * and one of them, or a script by its id. Shared by the app and the Worker, like
 * `script-query.ts`.
 */
import type { ConnectorSiteScript } from './connector-fetch.ts';
import { cleanScriptId, type SiteScriptRef } from './connector-open.ts';

/** What our server answers: `version` is the connector's own, as in `ConnectorList`. */
export interface ConnectorScriptAnswer extends ConnectorSiteScript {
	version: number;
}

const VERSION = /^[\w.-]{1,32}$/;

/** `version`: one of the script's versions, or `latest`; left out, only their names. */
export function connectorScriptParams(ref: SiteScriptRef): URLSearchParams {
	if ('id' in ref) return new URLSearchParams({ id: ref.id });
	const { number, version } = ref;
	return new URLSearchParams({ script: String(number), ...(version ? { version } : {}) });
}

/** Whether the app asks for one script, rather than a list. */
export const asksForScript = (params: URLSearchParams): boolean =>
	params.has('script') || params.has('id');

/** The reverse, for the Worker. Undefined for anything that can't be a script. */
export function readScriptAsk(params: URLSearchParams): SiteScriptRef | undefined {
	if (params.has('id')) {
		const id = cleanScriptId(params.get('id'));
		return id === undefined ? undefined : { id };
	}
	const number = params.get('script') ?? '';
	const version = params.get('version');
	if (!/^\d{1,9}$/.test(number) || (version !== null && !VERSION.test(version))) return undefined;
	return { number: Number(number), ...(version === null ? {} : { version }) };
}
