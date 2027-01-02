// The first file in the sealed frame a PDF is read in (src/lib/ui/pdf/pdf-box.ts): it starts the
// reader, which then hears from the page alone. A file, not inline, so the Content Security
// Policy needs no hash for it.
addEventListener(
	'message',
	function (event) {
		if (event.source !== parent) return;
		window.readerParts = { port: event.ports[0], worker: event.data.worker };
		var script = document.createElement('script');
		script.src = event.data.reader;
		document.body.append(script);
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
