// The app's first page: it goes on to the site, or says so when there's no internet.
const { site, system } = window.saloonApp;
const OPENED = 'opened';
const page = document.querySelector('main');
const again = document.querySelector('button');

// Once opened, the site keeps itself on the device and starts without the internet. A Mac's web
// engine doesn't keep it for apps, so there it's always asked for first.
const kept = () => system !== 'macos' && localStorage.getItem(OPENED) === 'yes';

async function start() {
	again.disabled = true;
	try {
		if (!kept())
			await fetch(`${site}/manifest.webmanifest`, { mode: 'no-cors', cache: 'no-store' });
		localStorage.setItem(OPENED, 'yes');
		location.replace(site);
	} catch {
		page.hidden = false;
		again.disabled = false;
	}
}

again.addEventListener('click', start);
start();
