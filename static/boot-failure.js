// The boot-failure screen, loaded by src/app.html before the app. Plain JavaScript that needs
// nothing from the app bundle, so a build that can't start shows its error instead of a blank
// page (there is no inspector on a phone). It holds the error text, build and device only, never
// game state. A file, not inline, so the Content Security Policy needs no hash for it.
(function () {
	// Copied from src/lib/core/brand.ts by `npm run brand:sync`, since this file can't import it.
	var APP_NAME = 'The Midnight Saloon'; // brand: name
	var REPOSITORY_URL = 'https://github.com/Phauks/the-midnight-saloon'; // brand: repository
	var errors = [];
	/** The first error's kind, for the count. */
	var firstName = '';
	/** The app's code files that failed to load, by address; '' when the browser names none. */
	var missing = [];
	var BUILD_FILE = /\/_app\/immutable\/[^\s)'"?#]+/;
	var BUILD = (document.currentScript && document.currentScript.dataset.build) || '';
	// Games and settings live on the device, so the app can't run where the browser
	// refuses this site storage (Brave Shields or a browser set to block all cookies):
	// reading localStorage then throws SecurityError. Say so instead of failing in pieces.
	var storageBlocked = false;
	try {
		window.localStorage.getItem('grim-games:storage-check');
	} catch (e) {
		storageBlocked = !!e && e.name === 'SecurityError';
	}
	var STORAGE_HELP =
		'This browser blocks site storage here, and your games and settings are kept on this device. ' +
		'Allow cookies and site data for this site, then reload. In Brave, tap the lion in the address bar, ' +
		'open Advanced controls and stop blocking cookies.';
	// Marks the page while animations are off, before the app can (ui/animations.svelte.ts), so the
	// loading screen's moons stand still too.
	try {
		var choice = JSON.parse(
			window.localStorage.getItem('grim-games:preferences:v1') || '{}'
		).animations;
		var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (choice === 'off' || (choice !== 'on' && reduce))
			document.documentElement.setAttribute('data-motion-off', '');
	} catch {
		// Unreadable settings: the app sorts it out once it is there.
	}
	// One of the loading screen's three towns (app.html), at random. Its pictures are asked for now,
	// ahead of the app's code: left to the styles, a slow connection brings them last.
	var TOWNS = ['virginia-city', 'downieville', 'oregon'];
	var town = TOWNS[Math.floor(Math.random() * TOWNS.length)];
	document.documentElement.setAttribute('data-town', town);
	[town + '-1', town + '-2'].forEach(function (name) {
		var picture = new Image();
		picture.fetchPriority = 'high';
		picture.src = '/towns/' + name + '.webp';
	});
	// Query strings and hashes can carry share links or room secrets: never copy them.
	function scrub(text) {
		return String(text).replace(/(\b(?:https?|wss?|blob):\/\/[^\s)'"?#]+)[?#][^\s)'"]*/g, '$1');
	}
	function sameOrigin(url) {
		try {
			return new URL(url, location.href).origin === location.origin;
		} catch {
			return true;
		}
	}
	function noteMissing(text) {
		var file = BUILD_FILE.exec(text);
		if (file) missing.push(file[0]);
		// Safari names no file (stale-build.svelte.ts has what each browser says).
		else if (/Importing a module script failed/.test(text)) missing.push('');
	}
	function remember(error, fallback) {
		noteMissing(error instanceof Error ? error.message : String(error || fallback || ''));
		if (errors.length >= 5) return;
		if (!errors.length) firstName = error instanceof Error ? error.name : 'FileNotLoaded';
		if (error instanceof Error) {
			var stack = (error.stack || '').split('\n').slice(0, 6).join('\n');
			errors.push(scrub(error.name + ': ' + error.message + (stack ? '\n' + stack : '')));
		} else if (typeof error === 'string') errors.push(scrub(error));
		else if (fallback) errors.push(scrub(fallback));
	}
	addEventListener(
		'error',
		function (event) {
			var target = event.target;
			// A script or stylesheet that failed to load (capture phase sees those too).
			if (target && target !== window && (target.src || target.href)) {
				// The app is only our own files, so another site's script failing can't stop it.
				// A host can add one to the page (Cloudflare's Web Analytics beacon) that the
				// Content Security Policy then blocks.
				if (sameOrigin(target.src || target.href))
					remember('Could not load ' + (target.src || target.href));
			} else if (!/ResizeObserver loop/.test(event.message || '')) {
				// ResizeObserver loop warnings are harmless (isBenignBrowserError in app-error.ts).
				remember(event.error, event.message);
			}
		},
		true
	);
	addEventListener('unhandledrejection', function (event) {
		remember(event.reason, 'a promise was rejected');
	});

	function booted() {
		var root = document.getElementById('app-root');
		if (!root) return false;
		// "Something went wrong" (ErrorPage) with one of the app's files missing isn't a start:
		// the page tries again, as when nothing was drawn at all. Its styles are the logo
		// screen's, which the app already asked for, so it draws even when they never came.
		if (missing.length && root.querySelector('[data-testid="page-failed"]')) return false;
		return !!root.querySelector(':scope > :not(script)');
	}
	function el(tag, text, style) {
		var node = document.createElement(tag);
		if (text) node.textContent = text;
		if (style) node.style.cssText = style;
		return node;
	}
	// Every screen of the app's that says something broke looks the same (SignScreen): the logo,
	// what happened, then the ways on, stacked. The colours are the first theme's.
	var BUTTON =
		'display:flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border:1px solid #6b4130;border-radius:10px;background:transparent;color:#efe2c4;font:inherit;font-weight:600;text-align:center;text-decoration:none;cursor:pointer;';
	var MAIN_BUTTON = BUTTON + 'border-color:#e7c873;background:#e7c873;color:#140b0b;';
	/** A copy of the loading screen's logo (app.html), standing still but for one swing. */
	function sign() {
		var box = el('div', '', 'width:min(24rem,80vw);fill:#e7c873;text-align:center;');
		var art = document.querySelector('#boot-loading > svg');
		if (!art) {
			box.style.cssText += 'color:#e7c873;font-size:1.7rem;';
			box.textContent = APP_NAME;
			return box;
		}
		var copy = art.cloneNode(true);
		copy.style.width = '100%';
		copy.querySelectorAll('[id]').forEach(function (part) {
			var moon = /^boot-moon-(\d+)$/.exec(part.id);
			// The loading screen's moves hang on the ids; the swing has its own name.
			if (moon) part.classList.add('swing-moon-' + moon[1]);
			part.removeAttribute('id');
		});
		copy.querySelectorAll('.dark').forEach(function (part) {
			part.style.fill = '#4f4028';
		});
		box.setAttribute('role', 'img');
		box.setAttribute('aria-label', APP_NAME);
		box.appendChild(copy);
		return box;
	}
	/**
	 * Asks again, past the browser's own cache, for each of this page's build files that is the
	 * app's page instead. Until 2026-12-22 the server answered a build file it didn't have with
	 * that page, and the browser keeps build files for a year (static/_headers), so one asked for
	 * while a deploy was still arriving broke every start ("couldn't start", a script served as
	 * text/html).
	 */
	async function freshenFiles() {
		var files = performance.getEntriesByType('resource').map(function (entry) {
			return new URL(entry.name).pathname;
		});
		files = new Set(files.concat(missing).filter((path) => BUILD_FILE.test(path)));
		await Promise.all(
			[...files].map(async (file) => {
				try {
					var kept = await fetch(file, { cache: 'force-cache' });
					if (kept.ok && !/^text\/html/i.test(kept.headers.get('Content-Type') || '')) return;
					// Read to its end, or the browser doesn't keep it.
					await (await fetch(file, { cache: 'reload' })).arrayBuffer();
				} catch {
					// Not reachable now: the next load asks again.
				}
			})
		);
	}
	async function reloadLatest() {
		forgetTries();
		// Drops the offline copy of the app only; saved games and settings live elsewhere.
		try {
			var registrations = await navigator.serviceWorker.getRegistrations();
			await Promise.all(registrations.map((r) => r.unregister()));
			var keys = await caches.keys();
			await Promise.all(keys.map((k) => caches.delete(k)));
		} catch {
			// Reloading anyway is the best left to try.
		}
		await freshenFiles();
		location.reload();
	}

	// A deploy takes a while to reach every Cloudflare location, so a page can come from one
	// build and ask for a file from a place that holds the other. Nothing is wrong with either:
	// the page tries again by itself, a little later each time, under the loading sign.
	var TRIES_KEY = 'grim-games:boot-tries';
	/**
	 * Seconds to wait before each try, a little over a minute with the loads between them. Three
	 * tries in 25 seconds fell short on one of the first three deploys measured (2026-12-22):
	 * four pages gave up, and another opened only after 33 seconds.
	 */
	var WAITS = [1, 4, 8, 10, 12, 15];
	/** Tries older than this belong to an earlier trouble. */
	var TRIES_LAST_MS = 60000;
	var trying = false;
	function forgetTries() {
		try {
			sessionStorage.removeItem(TRIES_KEY);
		} catch {
			// Storage blocked: none were kept.
		}
	}
	/** Loads the page again, if a file was missing or never came; false once that hasn't helped. */
	function tryAgain() {
		if (trying) return true;
		// Another error would only come again, and offline there is nothing to ask.
		if (navigator.onLine === false || (errors.length && !missing.length)) return false;
		var tries = 0;
		try {
			var kept = JSON.parse(sessionStorage.getItem(TRIES_KEY) || 'null');
			if (kept && Date.now() - kept.at < TRIES_LAST_MS) tries = kept.tries;
			// A file that never came, without an error, is asked for once more.
			if (tries >= (missing.length ? WAITS.length : 1)) return false;
			sessionStorage.setItem(TRIES_KEY, JSON.stringify({ tries: tries + 1, at: Date.now() }));
		} catch {
			return false;
		}
		trying = true;
		setTimeout(async function () {
			// A file that never arrives now is no reason to wait longer.
			await Promise.race([freshenFiles(), new Promise((done) => setTimeout(done, 10000))]);
			if (!booted()) location.reload();
		}, WAITS[tries] * 1000);
		return true;
	}
	// Adds one to the server's anonymous count of errors (src/lib/core/protocol/errors/counts-protocol.ts):
	// the version and the error's kind, never its message.
	function count() {
		var build = / · ([0-9a-f]{7}) · /.exec(BUILD);
		if (!build || storageBlocked || navigator.onLine === false) return;
		// A browser driven by a program counts nothing (src/lib/features/errors/counts.ts).
		if (navigator.webdriver) return;
		// Turned off in Settings, Data (src/lib/features/errors/counts-switch.svelte.ts).
		if (window.localStorage.getItem('grim-games:counts-off:v1') === 'off') return;
		fetch('/api/counts', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			credentials: 'omit',
			body: JSON.stringify({
				kind: 'error',
				build: build[1],
				error: { area: 'boot', name: firstName || 'NeverStarted', place: '', handled: false }
			})
		}).catch(function () {});
	}
	function show() {
		if (document.getElementById('boot-failure')) return;
		// With storage blocked the app may draw a page and then fail, so don't wait for that.
		if (!storageBlocked && (booted() || tryAgain())) return;
		var details = storageBlocked
			? STORAGE_HELP
			: errors.length
				? errors.join('\n\n')
				: 'No error was caught: the app never started.';
		var screen = el(
			'div',
			'',
			'position:fixed;inset:0;z-index:2147483647;overflow:auto;display:flex;padding:24px 16px;box-sizing:border-box;background:radial-gradient(circle at 50% 40%,#2a1813,#140b0b 70%);color:#efe2c4;font:16px/1.4 system-ui,sans-serif;'
		);
		screen.id = 'boot-failure';
		screen.setAttribute('role', 'alert');
		// Centred, and from the top once it is taller than the screen.
		var box = el(
			'div',
			'',
			'display:flex;flex-direction:column;align-items:center;gap:1.25rem;margin:auto;width:min(100%,26rem);'
		);
		screen.appendChild(box);
		box.appendChild(sign());
		box.appendChild(
			el('h1', "Couldn't start", 'margin:0;font-size:1.5rem;color:#e7c873;text-align:center;')
		);
		box.appendChild(
			storageBlocked
				? el('p', details, 'margin:0;text-align:center;')
				: el(
						'pre',
						details,
						'margin:0;box-sizing:border-box;width:100%;padding:12px;max-height:30vh;overflow:auto;white-space:pre-wrap;word-break:break-word;background:#000;border-radius:8px;font:13px/1.4 ui-monospace,monospace;'
					)
		);
		box.appendChild(el('p', BUILD, 'margin:0;font-size:0.85rem;opacity:0.75;text-align:center;'));
		var ways = el(
			'div',
			'',
			'display:flex;flex-direction:column;gap:0.5rem;width:min(100%,17rem);'
		);
		box.appendChild(ways);
		var reload = el('button', 'Reload', MAIN_BUTTON);
		reload.type = 'button';
		reload.onclick = function () {
			forgetTries();
			location.reload();
		};
		var latest = el('button', 'Load the latest version', BUTTON);
		latest.type = 'button';
		latest.onclick = reloadLatest;
		var report = el('a', 'Copy and report on GitHub', BUTTON);
		// GitHub's issue chooser: the app, and so its Report form, didn't start. It can't be prefilled,
		// so the details go on the clipboard to paste into the form.
		report.href = REPOSITORY_URL + '/issues/new/choose';
		report.onclick = function () {
			try {
				navigator.clipboard.writeText(
					details + '\n\nBuild: ' + BUILD + '\nDevice: ' + navigator.userAgent
				);
			} catch {
				// No clipboard: the report page still opens.
			}
		};
		report.target = '_blank';
		report.rel = 'noopener';
		// Blocked storage isn't a bug to report, and there is no offline copy to drop.
		if (storageBlocked) ways.append(reload);
		else ways.append(reload, latest, report);
		document.body.appendChild(screen);
		count();
		// A slow start isn't a failed one: once the app draws, it works, so take the screen down.
		// Not for blocked storage, where the app can draw and then fail.
		if (storageBlocked) return;
		var watch = new MutationObserver(function () {
			if (!booted()) return;
			watch.disconnect();
			screen.remove();
		});
		watch.observe(document.body, { childList: true, subtree: true });
	}
	// The browser keeps the times of 250 files unless asked for more, and a page can load more.
	if (performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(2000);
	/**
	 * A slow connection still bringing the app's files hasn't failed (the loading sign in app.html
	 * shows meanwhile), so the screen waits until none has arrived for 15 seconds.
	 */
	function showOnceQuiet() {
		if (booted()) return;
		var last = performance.getEntriesByType('resource').reduce(function (latest, entry) {
			return Math.max(latest, entry.responseEnd);
		}, 0);
		if (errors.length || performance.now() - last >= 15000) show();
		else setTimeout(showOnceQuiet, 1000);
	}
	if (storageBlocked) addEventListener('DOMContentLoaded', show);
	// Give the app time to load its chunks on a slow connection; sooner once it has failed, and
	// soonest without one of its own files, which it can't start without.
	addEventListener('load', function () {
		setTimeout(function () {
			if (missing.length) show();
		}, 1000);
		setTimeout(function () {
			if (errors.length) show();
		}, 3000);
		setTimeout(showOnceQuiet, 10000);
	});
})();
