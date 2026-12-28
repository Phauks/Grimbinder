/**
 * Loads the app afresh at `href`, a page of the app's own. The address is added to the history
 * before the load, so the browser counts both sides of it as one page and Back stays inside the
 * app. `location.assign` starts another page, and Back from it loaded the whole app again
 * (Trevor, 2026-12-28: "pressing back from a group page reopens the app in a new page").
 */
export function loadAt(href: string): void {
	if (href !== location.href) history.pushState(null, '', href);
	location.reload();
}
