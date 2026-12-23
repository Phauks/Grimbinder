/**
 * `GET /api/workshop/items/<id>[/versions/<n>]/connector`: the scripts a published connector's
 * list holds (`src/lib/core/connectors`). Our server reads the list for the app, since most
 * sites don't answer browsers, but only the link a listed connector holds: never a link the
 * app sends, so this is no open proxy. Each answer is kept an hour, so a busy connector asks
 * its site once an hour at most.
 */
import {
	readConnectorFile,
	type ConnectorList
} from '../src/lib/core/connectors/connector-file.ts';
import { fetchConnectorList } from '../src/lib/core/connectors/connector-fetch.ts';
import type { ItemTarget } from '../src/lib/core/workshop/workshop.ts';
import { fail, json } from './friends/routes.ts';
import { USER_AGENT } from './user-agent.ts';
import type { WorkshopApi } from './workshop-api.ts';
import type { Reader } from './workshop-share.ts';

const CACHE_SECONDS = 3600;
/** The cache's own name for an answer; it is never fetched. */
const CACHE_ORIGIN = 'https://workshop-connector.invalid';

export async function connectorScripts(
	store: WorkshopApi,
	target: ItemTarget,
	reader: Reader
): Promise<Response> {
	const page = await store.page(target.id, reader);
	if (!page || page.item.kind !== 'connector')
		return fail(404, 'This is no longer in the Workshop.');
	const found = await store.file(target.id, target.version, reader);
	if (found === 'buy') return fail(402, 'Buy this item first.');
	const read = found && readConnectorFile(found.file);
	if (!found || !read?.ok) return fail(404, 'This is no longer in the Workshop.');

	const key = new Request(`${CACHE_ORIGIN}/${target.id}/${found.version}`);
	const cache = (caches as unknown as { default: Cache }).default;
	const kept = await cache.match(key);
	if (kept) return kept;

	const result = await fetchConnectorList(read.file.url, fetch, USER_AGENT);
	if (!result.ok) return fail(502, result.problem);
	const answer = json({ version: found.version, scripts: result.scripts } satisfies ConnectorList);
	answer.headers.set('Cache-Control', `public, max-age=${CACHE_SECONDS}`);
	await cache.put(key, answer.clone());
	return answer;
}
