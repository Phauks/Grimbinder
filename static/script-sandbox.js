// The only file in the sealed frame an imported table's scripts run in (script-box.ts): it starts
// the worker it is handed, passes that its line to the page, and does nothing else. A file, not
// inline, so the Content Security Policy needs no hash for it.
addEventListener(
	'message',
	function (event) {
		if (event.source !== parent) return;
		var url = URL.createObjectURL(new Blob([event.data], { type: 'text/javascript' }));
		new Worker(url).postMessage(null, event.ports);
	},
	{ once: true }
);
// Neither the page around it nor what the app keeps on this device may be in reach from here.
function reaches(what) {
	try {
		return !!what();
	} catch {
		return false;
	}
}
var open = [() => parent.document, () => localStorage, () => document.cookie].some(reaches);
parent.postMessage(open ? 'script-sandbox-open' : 'script-sandbox', '*');
