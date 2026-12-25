/**
 * `GET /api/workshop/items/<id>[/versions/<n>]/connector`: the scripts a published connector's
 * list holds, or, for a connector that searches, one page of what its site found for the words
 * and filters in the query string (`src/lib/core/connectors`). `?script=<number>` asks for one
 * script's versions instead, and `&version=` for one of them too, for a connector with `versions`;
 * `?id=` asks for one script a list only names, for a connector with `open`.
 * Our server asks for the app, since most sites don't answer browsers, but only at the addresses
 * a listed connector holds: never a link the app sends, so this is no open proxy. A list is kept an hour, so a busy connector asks its
 * site once an hour at most; each page of a search is kept ten minutes. New searches are limited
 * per caller, so nobody can have our server flood a site.
 */
import {
	readConnectorFile,
	type ConnectorList
} from '../src/lib/core/connectors/connector-file.ts';
import {
	fetchConnector,
	fetchConnectorScript,
	openConnectorScript
} from '../src/lib/core/connectors/connector-fetch.ts';
import {
	EMPTY_SCRIPT_QUERY,
	readScriptQuery,
	scriptQueryParams
} from '../src/lib/core/connectors/script-query.ts';
import {
	asksForScript,
	connectorScriptParams,
	readScriptAsk,
	type ConnectorScriptAnswer
} from '../src/lib/core/connectors/script-ask.ts';
import type { ItemTarget } from '../src/lib/core/workshop/workshop.ts';
import { fail, json } from './friends/routes.ts';
import { USER_AGENT } from './user-agent.ts';
import type { WorkshopApi } from './workshop-api.ts';
import type { Reader } from './workshop-share.ts';

const LIST_SECONDS = 3600;
const SEARCH_SECONDS = 600;
/** The cache's own name for an answer; it is never fetched. */
const CACHE_ORIGIN = 'https://workshop-connector.invalid';

export async function connectorScripts(
	store: WorkshopApi,
	target: ItemTarget,
	reader: Reader,
	params: URLSearchParams,
	/** Whether the caller may ask the site something new; counts this ask. */
	mayAsk: () => Promise<boolean>
): Promise<Response> {
	const page = await store.page(target.id, reader);
	if (!page || page.item.kind !== 'connector')
		return fail(404, 'This is no longer in the Workshop.');
	const found = await store.file(target.id, target.version, reader);
	const read = found && readConnectorFile(found.file);
	if (!found || !read?.ok) return fail(404, 'This is no longer in the Workshop.');

	const { file } = read;
	const wanted = asksForScript(params);
	const one = wanted ? readScriptAsk(params) : undefined;
	if (wanted && !(one && ('id' in one ? file.open : file.versions))) {
		return fail(400, 'There is no such script.');
	}
	const searches = file.search !== undefined;
	const ask = searches ? readScriptQuery(params) : { query: EMPTY_SCRIPT_QUERY, page: 1 };
	if (!ask) return fail(400, 'There is no such page.');
	const asked = one
		? `?${connectorScriptParams(one)}`
		: searches
			? `?${scriptQueryParams(ask.query, ask.page)}`
			: '';
	const key = new Request(`${CACHE_ORIGIN}/${target.id}/${found.version}${asked}`);
	const cache = (caches as unknown as { default: Cache }).default;
	const kept = await cache.match(key);
	if (kept) return kept;
	if (!(await mayAsk())) return fail(429, 'Too many searches. Wait a minute, then try again.');

	const result = one
		? 'id' in one
			? await openConnectorScript(file, fetch, USER_AGENT, one.id)
			: await fetchConnectorScript(file, fetch, USER_AGENT, one.number, one.version)
		: await fetchConnector(file, fetch, USER_AGENT, searches ? ask : undefined);
	if (!result.ok) return fail(502, result.problem);
	const answer = json({ version: found.version, ...result.found } satisfies
		ConnectorList | ConnectorScriptAnswer);
	const seconds = one || searches ? SEARCH_SECONDS : LIST_SECONDS;
	answer.headers.set('Cache-Control', `public, max-age=${seconds}`);
	await cache.put(key, answer.clone());
	return answer;
}
