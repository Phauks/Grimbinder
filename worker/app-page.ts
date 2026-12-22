/**
 * The answer for an address no static file matches (`not_found_handling: "none"` in
 * wrangler.jsonc): the app's page, as every route is the same page.
 *
 * Except a build file, `/_app/`. A deploy takes a while to reach every Cloudflare location, so a
 * page from one build can ask a place that holds the other for its files
 * (developers.cloudflare.com/workers/versions-and-deployments/version-skew/). Answered with the
 * page, under build files' own headers, the browser kept that for a year in the file's place and
 * the app never started there again. A 404 isn't kept, and `static/boot-failure.js` tries again.
 */
export async function appPage(
	request: Request,
	assets: Pick<Fetcher, 'fetch'>,
	url: URL
): Promise<Response> {
	if (url.pathname.startsWith('/_app/')) {
		return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
	}
	return assets.fetch(new Request(new URL('/', url), request));
}
