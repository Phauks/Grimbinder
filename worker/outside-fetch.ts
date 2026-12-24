/**
 * Asking another site for something. An answer that sends us elsewhere is followed only within
 * that site (`botcscripts.com` answers from `www.botcscripts.com`) or to a host the caller names,
 * so a site can't have the Worker ask an address of its choosing.
 */
const MAX_HOPS = 4;

const within = (host: string, site: string): boolean => host === site || host.endsWith(`.${site}`);

export async function fetchOutside(
	address: string,
	init: RequestInit,
	/** Other sites this one may hand us to, such as the one that keeps its files. */
	alsoFrom: readonly string[] = []
): Promise<Response> {
	let url = new URL(address);
	const sites = [url.hostname.replace(/^www\./, ''), ...alsoFrom];
	for (let hop = 0; hop < MAX_HOPS; hop++) {
		const answer = await fetch(url, { ...init, redirect: 'manual' });
		const next = answer.headers.get('Location');
		if (answer.status < 300 || answer.status > 399 || !next) return answer;
		await answer.body?.cancel();
		url = new URL(next, url);
		if (url.protocol !== 'https:' || !sites.some((site) => within(url.hostname, site)))
			throw new Error(`${sites[0]} sent us to another site.`);
	}
	throw new Error(`${sites[0]} sent us round in circles.`);
}
