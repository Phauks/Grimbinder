/**
 * How the app asks our server for one script on a connector's site: its versions, and one of
 * them. Shared by the app and the Worker, like `script-query.ts`.
 */
import type { ConnectorSiteScript } from './connector-fetch.ts';

/** What our server answers: `version` is the connector's own, as in `ConnectorList`. */
export interface ConnectorScriptAnswer extends ConnectorSiteScript {
	version: number;
}

const VERSION = /^[\w.-]{1,32}$/;

/** `version`: one of the script's versions, or `latest`; left out, only their names. */
export function connectorScriptParams(number: number, version?: string): URLSearchParams {
	return new URLSearchParams({ script: String(number), ...(version ? { version } : {}) });
}

/** The reverse, for the Worker. Undefined for anything that isn't a script's number. */
export function readScriptAsk(
	params: URLSearchParams
): { number: number; version?: string } | undefined {
	const number = params.get('script') ?? '';
	const version = params.get('version');
	if (!/^\d{1,9}$/.test(number) || (version !== null && !VERSION.test(version))) return undefined;
	return { number: Number(number), ...(version === null ? {} : { version }) };
}
