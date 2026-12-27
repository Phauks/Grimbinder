import { APP_NAME, BRAND } from '#lib/core/brand.ts';
import { LOGO_ART } from '#lib/core/logo/logo-art.ts';
import { litPath } from '#lib/core/logo/moon-light.ts';
import { errors } from '#lib/i18n/messages/en/errors.ts';
import { BARE_COLOURS } from '#lib/ui/themes/grimoire/bare-colours.ts';
import { standing } from './moons/draw.ts';

/** The logo with its moons standing as crescents; a name it doesn't say is written out. */
function sign(): string {
	const { moons, moonsY: y, moonRadius: r, width, height, letters } = LOGO_ART;
	if (BRAND.logoSays !== APP_NAME) return `<p class="name">${APP_NAME}</p>`;
	const drawn = moons.map(
		(moon) =>
			`<circle opacity="0.28" cx="${moon.x}" cy="${y}" r="${r}"/><path d="${litPath(moon, standing(false, moon))}"/>`
	);
	return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${APP_NAME}">${drawn.join('')}<path d="${letters}"/></svg>`;
}

/**
 * Shown for an app address when no copy of the app is stored and the network failed, instead
 * of the browser's own error page (Trevor, 2026-10-31: opening a game gave "Failed to fetch").
 * It loads the app again by itself once the device is back online. It looks like the app's other
 * error screens (SignScreen), in the first theme's colours and the English words: the service
 * worker can't read the app's theme or language. Its moons stand still, as it can't tell
 * whether animations are off.
 */
export function couldNotOpen(): Response {
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${errors['errors.offlineTitle']}</title>
<style>
:root{color-scheme:dark}
body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:1.5rem;box-sizing:border-box;padding:1.5rem;background:radial-gradient(circle at 50% 40%,${BARE_COLOURS.raised},${BARE_COLOURS.surface} 70%);color:${BARE_COLOURS.text};font:1rem system-ui,sans-serif;text-align:center}
svg{width:min(24rem,80vw);fill:${BARE_COLOURS.accent}}
h1,p{margin:0}
h1+p{margin-top:0.5rem}
h1,.name{color:${BARE_COLOURS.accent};font-size:1.5rem}
button{font:inherit;font-weight:600;width:min(17rem,80vw);min-height:2.75rem;border:0;border-radius:0.6rem;background:${BARE_COLOURS.accent};color:${BARE_COLOURS.surface};cursor:pointer}
</style>
</head><body>${sign()}<div><h1>${errors['errors.offlineTitle']}</h1><p>${errors['errors.checkConnection']}</p></div>
<button type="button" data-way-back onclick="location.reload()">${errors['errors.tryAgain']}</button>
<script>addEventListener('online',()=>location.reload())</script></body></html>`;
	return new Response(html, {
		status: 503,
		headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
	});
}
