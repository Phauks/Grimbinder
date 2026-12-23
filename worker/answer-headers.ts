/**
 * The headers every answer of the Worker's carries, as `static/_headers` gives the files that
 * are served without it: the browser never guesses a type, other sites can't frame an answer,
 * and once here a browser only ever uses https.
 */
const EVERY_ANSWER: Readonly<Record<string, string>> = {
	'X-Content-Type-Options': 'nosniff',
	'X-Frame-Options': 'SAMEORIGIN',
	'Content-Security-Policy': "frame-ancestors 'self'",
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
};

/** The answer with those headers where a route set none of its own, and text that says it is UTF-8. */
export function withAnswerHeaders(answer: Response): Response {
	// A socket's answer has no page to protect, and can't be made again.
	if (answer.status === 101) return answer;
	const headers = new Headers(answer.headers);
	for (const [name, value] of Object.entries(EVERY_ANSWER))
		if (!headers.has(name)) headers.set(name, value);
	if (headers.get('Content-Type') === 'text/html')
		headers.set('Content-Type', 'text/html; charset=utf-8');
	return new Response(answer.body, {
		status: answer.status,
		statusText: answer.statusText,
		headers
	});
}

/**
 * Whether a socket is opened by another site's page. A browser always says which page asks, and
 * sends our cookie with it; Cloudflare's call servers, which open some of ours, say nothing.
 */
export function foreignSocket(request: Request, url: URL): boolean {
	if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return false;
	const origin = request.headers.get('Origin');
	return origin !== null && origin !== url.origin;
}
