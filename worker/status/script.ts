/**
 * What the page does in the browser: asks for itself again each minute, on return to it and on
 * Refresh, and opens a day's details (day-details.ts). A strip of days is one stop for the Tab key; the arrow keys move along it.
 */
export const SCRIPT = `
const find = (what) => document.querySelector(what);
let shown;
function pick(bar) {
	for (const each of bar.parentElement.children) each.tabIndex = each === bar ? 0 : -1;
}
function show(bar) {
	if (!bar) return;
	const box = find('dialog');
	shown = bar.id;
	pick(bar);
	box.querySelector('h2').textContent = bar.dataset.day;
	box.querySelector('header p').textContent = bar.parentElement.dataset.part;
	const about = box.querySelector('.about');
	about.replaceChildren(document.getElementById(bar.dataset.about).content.cloneNode(true));
	about.scrollTop = 0;
	const [before, after] = box.querySelectorAll('[data-step]');
	lead(before, 'Day before', bar.previousElementSibling);
	lead(after, 'Day after', bar.nextElementSibling);
	if (!box.open) box.showModal();
	else if (document.activeElement === document.body || document.activeElement.disabled) (before.disabled ? after : before).focus();
}
/* The button to the day beside, which says its date (Trevor, 2026-12-27); without one, only what it is for. */
function lead(button, name, to) {
	const date = to?.dataset.date;
	button.disabled = !to;
	button.querySelector('span').textContent = date ?? name;
	button.setAttribute('aria-label', date ? name + ', ' + date : name);
}
function step(bar, by) {
	return by < 0 ? bar?.previousElementSibling : bar?.nextElementSibling;
}
const ARROWS = { ArrowLeft: -1, ArrowRight: 1 };
addEventListener('click', ({ target }) => {
	if (target.closest('#refresh')) return refreshNow();
	const by = target.closest('[data-step]')?.dataset.step;
	if (by) show(step(document.getElementById(shown), Number(by)));
	else if (target.closest('.x') || target.matches('dialog')) find('dialog').close();
	else show(target.closest('.bars button'));
});
addEventListener('keydown', (event) => {
	const by = ARROWS[event.key];
	if (!by) return;
	const open = find('dialog').open;
	const next = step(open ? document.getElementById(shown) : event.target.closest('.bars button'), by);
	if (!next) return;
	event.preventDefault();
	if (open) return show(next);
	pick(next);
	next.focus();
});
document.addEventListener('close', () => document.getElementById(shown)?.focus({ preventScroll: true }), true);
async function latest() {
	const answer = await fetch('/', { cache: 'no-store' });
	if (!answer.ok) throw answer.status;
	return new DOMParser().parseFromString(await answer.text(), 'text/html');
}
function put(next) {
	for (const each of document.querySelectorAll('details[open]')) {
		next.getElementById(each.id)?.setAttribute('open', '');
	}
	const active = document.activeElement;
	const on = active?.closest('details')?.id;
	const again = active?.closest('main button')?.id;
	find('main').replaceWith(next.querySelector('main'));
	if (on) document.getElementById(on)?.querySelector('summary').focus({ preventScroll: true });
	const button = again && document.getElementById(again);
	if (button) {
		if (button.closest('.bars')) pick(button);
		button.focus({ preventScroll: true });
	}
	document.title = next.title;
}
let busy = false;
async function refreshNow() {
	if (busy) return;
	busy = true;
	const button = find('#refresh');
	button.setAttribute('aria-busy', 'true');
	try {
		// At least one turn of the icon, so a quick answer still shows that something happened.
		const [next] = await Promise.all([latest(), new Promise((done) => setTimeout(done, 600))]);
		put(next);
	} catch {
		find('.now p').textContent = "Couldn't refresh. Check your connection.";
		button.removeAttribute('aria-busy');
	}
	busy = false;
}
async function refreshQuietly() {
	if (document.hidden || busy) return;
	try {
		const next = await latest();
		if (!busy) put(next);
	} catch {}
}
setInterval(refreshQuietly, 60000);
document.addEventListener('visibilitychange', refreshQuietly);
`;
