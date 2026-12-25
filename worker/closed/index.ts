/**
 * The page people get when our own server is what broke (M190). This Worker is always deployed
 * and answers nothing, until a route for the site is added to it in Cloudflare: a route is asked
 * before the app's Worker, which holds the address as a Custom Domain
 * (developers.cloudflare.com/workers/configuration/routing/routes/). The steps are in README,
 * Maintenance. It uses nothing of the app's server, so nothing broken there breaks it.
 */
import { APP_NAME } from '../../src/lib/core/brand.ts';
import {
	MAINTENANCE_HEADER,
	maintenanceAt,
	readPlan,
	toHeader
} from '../../src/lib/core/maintenance/maintenance.ts';
import { maintenance as words } from '../../src/lib/i18n/messages/en/maintenance.ts';

const headers = {
	'Cache-Control': 'no-store',
	'Retry-After': '600',
	'X-Content-Type-Options': 'nosniff'
};

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${APP_NAME}</title>
<style>
	body { min-height: 100vh; margin: 0; display: grid; place-content: center; justify-items: center; gap: 1rem; box-sizing: border-box; padding: 1.5rem; background: #170d0a; color: #f3e6c8; font-family: system-ui, sans-serif; text-align: center; }
	p, h1 { margin: 0; }
	h1 { color: #e8c86e; font-size: 1.5rem; }
	a { display: grid; place-content: center; min-height: 2.75rem; margin-top: 1rem; padding: 0 1.5rem; border-radius: 0.6rem; background: #e8c86e; color: #170d0a; font-weight: 600; text-decoration: none; }
</style>
</head>
<body>
<p>${APP_NAME}</p>
<h1>${words['maintenance.down']}</h1>
<p>${words['maintenance.backUnknown']}</p>
<a href="">${words['maintenance.again']}</a>
</body>
</html>`;

export default {
	fetch(request): Response {
		// An app already on a device opens by itself and hears of it here, as from the app's own
		// server (worker/maintenance.ts).
		if (new URL(request.url).pathname.startsWith('/api/')) {
			const now = maintenanceAt(readPlan('on')!, Date.now());
			return Response.json(
				{ error: words['maintenance.down'] },
				{ status: 503, headers: { ...headers, [MAINTENANCE_HEADER]: toHeader(now) } }
			);
		}
		return new Response(page, {
			status: 503,
			headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' }
		});
	}
} satisfies ExportedHandler;
