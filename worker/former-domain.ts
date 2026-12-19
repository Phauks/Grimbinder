/**
 * The app's former addresses (`BRAND.formerDomains`). A Cloudflare Redirect Rule on each sends
 * every address to the current one, except `/service-worker.js`, which comes here.
 *
 * Why that one stays: a device that opened the app on a former address keeps a copy of it, and
 * its service worker answers every page from that copy without asking the network
 * (`src/service-worker.ts`), so a redirect alone never reaches it. The browser still asks for
 * `/service-worker.js` to look for an update, and a service worker can't be redirected, so this
 * answers with one that installs at once, clears the old copy, sends each open page to the same
 * address on the current domain and unregisters itself. Data kept on the device stays with the
 * old address; browsers keep it per site.
 */
import { BRAND, SITE_URL } from '../src/lib/core/brand.ts';

/** Whether `hostname` is one the app has moved away from. */
export function isFormerHost(hostname: string): boolean {
	return (BRAND.formerDomains as readonly string[]).includes(hostname);
}

/** The service worker served on a former address. */
export function retiringServiceWorker(site: string = SITE_URL): string {
	return `// This app moved to ${site}.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
	event.waitUntil((async () => {
		await self.clients.claim();
		const keys = await caches.keys();
		await Promise.all(keys.map((key) => caches.delete(key)));
		const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
		await self.registration.unregister();
		await Promise.all(pages.map((page) => {
			const from = new URL(page.url);
			return page.navigate(${JSON.stringify(site)} + from.pathname + from.search + from.hash).catch(() => undefined);
		}));
	})());
});
`;
}

/** The answer for `/service-worker.js` on a former address. */
export function retiringServiceWorkerResponse(): Response {
	return new Response(retiringServiceWorker(), {
		headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }
	});
}
