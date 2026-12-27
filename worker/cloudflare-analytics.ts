/**
 * Asks Cloudflare's GraphQL Analytics API about the account, with a token that may only read
 * analytics (developers.cloudflare.com/analytics/graphql-api/): the call data (voice-budget.ts)
 * and the server's load (load.ts).
 */
export interface AnalyticsEnv {
	/** The Cloudflare account that is asked about. */
	CF_ACCOUNT_ID?: string;
	/** An API token with Account Analytics Read only; without it, nothing is read. */
	CF_ANALYTICS_TOKEN?: string;
}

const GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql';

interface Answer<T> {
	data?: { viewer?: { accounts?: T[] } };
	errors?: { message?: string }[] | null;
}

export const workerFetch: typeof fetch = (input, init) => fetch(input, init);

/**
 * What the query's one account holds, by the names the query gives; undefined when it can't be
 * read. `$account` is filled in here, and `what` names the reading in the logs.
 */
export async function askAnalytics<T>(
	env: AnalyticsEnv,
	what: string,
	query: string,
	variables: Record<string, string | string[]>,
	fetcher = workerFetch
): Promise<T | undefined> {
	if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) return undefined;
	try {
		const response = await fetcher(GRAPHQL, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({ query, variables: { account: env.CF_ACCOUNT_ID, ...variables } })
		});
		const json = (await response.json()) as Answer<T>;
		const account = json.data?.viewer?.accounts?.[0];
		if (response.ok && !json.errors?.length && account) return account;
		console.error(`${what}: not read`, response.status, json.errors?.[0]?.message ?? '');
	} catch (error) {
		console.error(`${what}: not read`, String(error));
	}
	return undefined;
}
