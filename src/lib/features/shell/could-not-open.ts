import { errors } from '#lib/i18n/messages/en/errors.ts';

/**
 * Shown for an app address when no copy of the app is stored and the network failed, instead
 * of the browser's own error page (Trevor, 2026-10-31: opening a game gave "Failed to fetch").
 * It loads the app again by itself once the device is back online. The service worker can't
 * read the app's language, so the words are the English error page's own.
 */
export function couldNotOpen(): Response {
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${errors['errors.pageFailedDetail']}</title>
<style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-content:center;gap:1rem;text-align:center;font:1rem system-ui,sans-serif}button{font:inherit;min-height:2.75rem;padding:0 1.5rem}</style>
</head><body><p>${errors['errors.pageFailedDetail']}</p>
<button type="button" data-way-back onclick="location.reload()">${errors['errors.tryAgain']}</button>
<script>addEventListener('online',()=>location.reload())</script></body></html>`;
	return new Response(html, {
		status: 503,
		headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
	});
}
