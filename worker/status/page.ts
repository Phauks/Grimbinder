/**
 * The status page as one HTML document (M207, "A: Day by day"). Nothing in it comes from the app's
 * own site: its letters, logo and icons travel with this Worker. The times are the reader's own.
 * With the page open, a small script asks for it again each minute.
 */
import { APP_NAME, BRAND, SITE_URL } from '../../src/lib/core/brand.ts';
import {
	downNow,
	MINUTE,
	partReports,
	SILENT_AFTER,
	STATUS_DAYS,
	STATUS_PARTS,
	type DayState,
	type PartReport,
	type PlannedWork,
	type Problem,
	type Span,
	type StatusPart,
	type StatusRecord
} from '../../src/lib/core/status/status.ts';
import { LOGO_ART } from '../../src/lib/core/logo/logo-art.ts';
import { litPath } from '../../src/lib/core/logo/moon-light.ts';
import { dayStarts } from './days.ts';
import { DAY_WORDS, headline, length, PARTS, reaches } from './words.ts';

/** Phosphor's icons (MIT), as the app draws the same things. */
const ICONS = {
	caret:
		'm213.66 101.66l-80 80a8 8 0 0 1-11.32 0l-80-80a8 8 0 0 1 11.32-11.32L128 164.69l74.34-74.35a8 8 0 0 1 11.32 11.32',
	ok: 'M173.66 98.34a8 8 0 0 1 0 11.32l-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L112 148.69l50.34-50.35a8 8 0 0 1 11.32 0M232 128A104 104 0 1 1 128 24a104.11 104.11 0 0 1 104 104m-16 0a88 88 0 1 0-88 88a88.1 88.1 0 0 0 88-88',
	bad: 'M236.8 188.09L149.35 36.22a24.76 24.76 0 0 0-42.7 0L19.2 188.09a23.51 23.51 0 0 0 0 23.72A24.35 24.35 0 0 0 40.55 224h174.9a24.35 24.35 0 0 0 21.33-12.19a23.51 23.51 0 0 0 .02-23.72m-13.87 15.71a8.5 8.5 0 0 1-7.48 4.2H40.55a8.5 8.5 0 0 1-7.48-4.2a7.59 7.59 0 0 1 0-7.72l87.45-151.87a8.75 8.75 0 0 1 15 0l87.45 151.87a7.59 7.59 0 0 1-.04 7.72M120 144v-40a8 8 0 0 1 16 0v40a8 8 0 0 1-16 0m20 36a12 12 0 1 1-12-12a12 12 0 0 1 12 12',
	report:
		'M144 92a12 12 0 1 1 12 12a12 12 0 0 1-12-12m-44-12a12 12 0 1 0 12 12a12 12 0 0 0-12-12m116 64a87.8 87.8 0 0 1-3 23l22.24 9.72A8 8 0 0 1 232 192a7.9 7.9 0 0 1-3.2-.67L207.38 182a88 88 0 0 1-158.76 0l-21.42 9.33a7.9 7.9 0 0 1-3.2.67a8 8 0 0 1-3.2-15.33L43 167a87.8 87.8 0 0 1-3-23v-8H16a8 8 0 0 1 0-16h24v-8a87.8 87.8 0 0 1 3-23l-22.2-9.67a8 8 0 1 1 6.4-14.66L48.62 74a88 88 0 0 1 158.76 0l21.42-9.36a8 8 0 0 1 6.4 14.66L213 89.05a87.8 87.8 0 0 1 3 23v8h24a8 8 0 0 1 0 16h-24ZM56 120h144v-8a72 72 0 0 0-144 0Zm64 95.54V136H56v8a72.08 72.08 0 0 0 64 71.54M200 144v-8h-64v79.54A72.08 72.08 0 0 0 200 144',
	open: 'M224 104a8 8 0 0 1-16 0V59.32l-66.33 66.34a8 8 0 0 1-11.32-11.32L196.68 48H152a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8Zm-40 24a8 8 0 0 0-8 8v72H48V80h72a8 8 0 0 0 0-16H48a16 16 0 0 0-16 16v128a16 16 0 0 0 16 16h128a16 16 0 0 0 16-16v-72a8 8 0 0 0-8-8',
	work: 'M226.76 69a8 8 0 0 0-12.84-2.88l-40.3 37.19l-17.23-3.7l-3.7-17.23l37.19-40.3A8 8 0 0 0 187 29.24A72 72 0 0 0 88 96a72.3 72.3 0 0 0 6 28.94L33.79 177c-.15.12-.29.26-.43.39a32 32 0 0 0 45.26 45.26c.13-.13.27-.28.39-.42L131.06 162A72 72 0 0 0 232 96a71.6 71.6 0 0 0-5.24-27M160 152a56.14 56.14 0 0 1-27.07-7a8 8 0 0 0-9.92 1.77l-55.9 64.74a16 16 0 0 1-22.62-22.62L109.18 133a8 8 0 0 0 1.77-9.93a56 56 0 0 1 58.36-82.31l-31.2 33.81a8 8 0 0 0-1.94 7.1l5.66 26.33a8 8 0 0 0 6.14 6.14l26.35 5.66a8 8 0 0 0 7.1-1.94l33.81-31.2A56.06 56.06 0 0 1 160 152'
} as const;

const icon = (name: keyof typeof ICONS) =>
	`<svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

const MOONS = LOGO_ART.moons
	.map(
		(moon) =>
			`<circle opacity=".28" cx="${moon.x}" cy="${LOGO_ART.moonsY}" r="${LOGO_ART.moonRadius}"/><path d="${litPath(moon, moon)}"/>`
	)
	.join('');
const LOGO =
	BRAND.logoSays === APP_NAME
		? `<svg class="logo" viewBox="0 0 ${LOGO_ART.width} ${LOGO_ART.height}" role="img" aria-label="${APP_NAME}">${MOONS}<path d="${LOGO_ART.letters}"/></svg>`
		: `<strong class="name">${APP_NAME}</strong>`;
const { left, top, width, height } = LOGO_ART.moonsBox;
const TAB_ICON = `data:image/svg+xml,${encodeURIComponent(
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top - (width - height) / 2} ${width} ${width}" fill="#e7c873">${MOONS}</svg>`
)}`;

/** The Grimoire theme's colours (src/lib/ui/themes/grimoire), the app's look until someone picks another. */
const STYLE = `
@font-face { font-family: Atkinson; src: url(/400.woff2) format("woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: Atkinson; src: url(/600.woff2) format("woff2"); font-weight: 600; font-display: swap; }
:root { color-scheme: dark; --ground: #140b0b; --raised: #2a1813; --ink: #efe2c4; --muted: #b9a782; --heading: #e7c873; --line: rgb(239 226 196 / .2); --ok: #6fb862; --some: #d07a22; --bad: #c4523d; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: radial-gradient(circle at 50% 25%, #3a1d1d, var(--ground) 75%) var(--ground); color: var(--ink); font: 400 1rem/1.45 Atkinson, system-ui, sans-serif; }
h1, h2, h3, p, ul, ol { margin: 0; padding: 0; list-style: none; }
h1, h2, h3 { color: var(--heading); font-weight: 600; }
strong { font-weight: 600; }
.page { display: grid; gap: 1rem; max-width: 68rem; margin: 0 auto; padding: 1rem 1rem 2rem; }
main { display: grid; gap: 1rem; min-width: 0; }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
.logo { display: block; height: 3.5rem; max-width: 100%; fill: var(--heading); }
.name { color: var(--heading); font-size: 1.4rem; }
.go { display: flex; gap: .5rem; }
.icon { display: block; flex: none; width: 1.25em; height: 1.25em; fill: currentColor; }
.button { display: inline-flex; align-items: center; justify-content: center; gap: .5rem; min-height: 2.75rem; padding: 0 1rem; border-radius: .75rem; box-shadow: inset 0 0 0 1px #8a7a5c; color: var(--ink); font-size: .95rem; font-weight: 600; line-height: 1.1; text-decoration: none; }
.button:hover { background: rgb(239 226 196 / .09); }
.button.main { background: #6b4130; box-shadow: inset 0 0 0 1px #8a7a5c, 0 .1875rem 0 #352018; }
.button.main:hover { filter: brightness(1.1); }
a:focus-visible { outline: .15rem solid var(--heading); outline-offset: .15rem; }
.muted { color: var(--muted); }
.now { display: flex; align-items: center; gap: 1rem; padding-block: 1rem; }
.now .icon { width: 3.5rem; height: 3.5rem; }
.good .icon { color: var(--ok); }
.wrong .icon { color: var(--bad); }
.closed .icon, .unsure .icon { color: var(--muted); }
h1 { font-size: 1.9rem; line-height: 1.2; }
h2 { font-size: 1.1rem; }
h3 { font-size: 1.05rem; }
.panel { border: 1px solid var(--line); border-radius: .75rem; background: var(--raised); }
section { padding: .75rem 1rem 1rem; }
section + section { border-top: 1px solid var(--line); }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .25rem 1rem; min-height: 2rem; }
.key { display: flex; flex-wrap: wrap; gap: .25rem 1rem; color: var(--muted); font-size: .85rem; }
.key span { display: inline-flex; align-items: center; gap: .4em; }
.key i { width: .7em; height: .9em; border-radius: .15em; }
i.ok { background: color-mix(in srgb, var(--ok) 75%, transparent); }
i.some { background: var(--some); }
i.bad { background: var(--bad); }
i.planned { background: var(--muted); }
i.none { background: rgb(239 226 196 / .12); }
.row { display: grid; grid-template-columns: 14rem minmax(0, 1fr) 4.5rem; align-items: center; gap: 1rem; padding-block: .75rem; }
.row + .row:not(.foot) { border-top: 1px solid var(--line); }
.foot { padding-block: 0; color: var(--muted); font-size: .85rem; }
.who { display: grid; gap: .1rem; }
.state { display: flex; align-items: center; gap: .35em; color: var(--muted); font-size: .9rem; }
.state.wrong { color: var(--ink); font-weight: 600; }
.bars { display: flex; gap: .15rem; height: 2.1rem; }
.bars i { flex: 1; min-width: 0; border-radius: .15rem; }
.figure { text-align: end; font-variant-numeric: tabular-nums; }
.ends { display: flex; justify-content: space-between; }
.steps { display: grid; gap: .5rem; padding-top: .25rem; }
.steps li { display: grid; grid-template-columns: 5rem minmax(0, 1fr); }
.steps p { white-space: pre-line; }
.steps + p { padding-top: .75rem; }
.history { margin-inline: -1rem; margin-bottom: -1rem; }
.history > li { border-top: 1px solid var(--line); }
.history > li:first-child { border-top: 0; }
summary { display: grid; grid-template-columns: 22rem minmax(0, 1fr) auto; align-items: center; gap: 0 1.5rem; min-height: 2.75rem; padding: .75rem 1rem; list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary:hover { background: rgb(239 226 196 / .05); }
summary:focus-visible { outline: .15rem solid var(--heading); outline-offset: -.15rem; }
summary .icon { color: var(--muted); }
details[open] > summary .icon { transform: rotate(180deg); }
.history .steps { margin: 0 1rem 1rem; padding: .1rem 0 .1rem 1rem; border-inline-start: .15rem solid var(--line); }
.empty { padding-top: .25rem; }
.whole { white-space: nowrap; }
@media (max-width: 40rem) {
	.logo { height: 4.5rem; }
	.go { width: 100%; }
	.go .button { flex: 1 1 auto; white-space: nowrap; }
	.now { padding-block: .5rem; }
	h1 { font-size: 1.6rem; }
	.row { grid-template-columns: minmax(0, 1fr) auto; gap: .5rem .75rem; }
	.bars, .ends { grid-column: 1 / -1; }
	.bars { grid-row: 2; gap: .09rem; }
	.foot > :first-child, .foot > .figure { display: none; }
	summary { grid-template-columns: minmax(0, 1fr) auto; }
	summary p { grid-area: 2 / 1; }
	summary .icon { grid-area: 1 / 2 / 3; }
}
@media (max-width: 23rem) { .go { flex-wrap: wrap; } }`;

const SCRIPT = `setInterval(async () => {
	if (document.hidden) return;
	try {
		const answer = await fetch('/', { cache: 'no-store' });
		if (!answer.ok) return;
		const next = new DOMParser().parseFromString(await answer.text(), 'text/html');
		for (const each of document.querySelectorAll('details[open]')) {
			next.getElementById(each.id)?.setAttribute('open', '');
		}
		const on = document.activeElement?.closest('details')?.id;
		document.querySelector('main').replaceWith(next.querySelector('main'));
		if (on) document.getElementById(on)?.querySelector('summary').focus({ preventScroll: true });
		document.title = next.title;
	} catch {}
}, 60000);`;

const escape = (text: string) => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** Rounded down, so 100% means nothing at all went wrong. */
const percent = (share: number | undefined): string => {
	if (share === undefined) return '';
	const down = Math.floor(share * 10_000 + 1e-6) / 100;
	return share === 1 ? '100%' : `${down.toFixed(2)}%`;
};

type Say = (time: number) => string;
/** Dates and times on the reader's clock. */
function clock(zone: string) {
	const say = (options: Intl.DateTimeFormatOptions): Say => {
		const format = new Intl.DateTimeFormat('en-US', { timeZone: zone, ...options });
		return (time) => format.format(time);
	};
	return {
		time: say({ hour: 'numeric', minute: '2-digit' }),
		timeAndZone: say({ hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
		day: say({ month: 'long', day: 'numeric' })
	};
}
type Clock = ReturnType<typeof clock>;

/** "December 14, 8:14 PM to 8:56 PM · 42 minutes" */
function when({ from, to }: Span, { day, time }: Clock): string {
	if (!to) return `Since ${day(from)}, ${time(from)}`;
	const end = day(to) === day(from) ? time(to) : `${day(to)}, ${time(to)}`;
	return `${day(from)}, ${time(from)} to ${end} · <span class="whole">${length(to - from)}</span>`;
}

function uptime(
	reports: PartReport[],
	starts: number[],
	kind: ReturnType<typeof now>['kind'],
	{ day }: Clock
): string {
	const seen = new Set(reports.flatMap(({ days }) => days));
	const key = (Object.keys(DAY_WORDS) as DayState[])
		.filter((state) => state !== 'none' || seen.has(state))
		.map((state) => `<span><i class="${state}"></i>${DAY_WORDS[state]}</span>`)
		.join('');
	const rows = reports.map(({ part, down, days, uptime: share }) => {
		const count = (state: DayState) => days.filter((each) => each === state).length;
		const told = (['ok', 'some', 'bad', 'planned', 'none'] as const)
			.filter(count)
			.map((state) => `${DAY_WORDS[state]}: ${count(state)} days`)
			.join(', ');
		const state =
			kind === 'unsure'
				? '<span class="state">Not checked</span>'
				: kind === 'closed'
					? `<span class="state closed">${icon('work')}Maintenance</span>`
					: down
						? `<span class="state wrong">${icon('bad')}Down</span>`
						: `<span class="state good">${icon('ok')}Working</span>`;
		const bars = days.map(
			(each, index) => `<i class="${each}" title="${day(starts[index])}: ${DAY_WORDS[each]}"></i>`
		);
		return `<div class="row"><div class="who"><strong>${PARTS[part].name}</strong>${state}</div><div class="bars" role="img" aria-label="${told}">${bars.join('')}</div><strong class="figure">${percent(share)}</strong></div>`;
	});
	return `<section><div class="head"><h2>Uptime</h2><div class="key">${key}</div></div>${rows.join('')}<div class="row foot"><div></div><div class="ends"><span>${STATUS_DAYS} days ago</span><span>Today</span></div><div class="figure">${STATUS_DAYS} days</div></div></section>`;
}

interface Step {
	at: number;
	text: string;
}

/** What happened in a problem, step by step, oldest first. */
function stepsOf({ down, notes = [], to: ended }: Problem): Step[] {
	const parts = (pick: (each: Problem['down'][number]) => boolean): StatusPart[] =>
		STATUS_PARTS.filter((part) => down.some((each) => each.part === part && pick(each)));
	const times = (of: 'from' | 'to') => [...new Set(down.flatMap((each) => each[of] ?? []))];
	return [
		...times('from').map((at) => ({
			at,
			text: reaches(
				parts(({ from }) => from === at),
				ended ? 'was' : 'is'
			)
		})),
		...times('to').map((at) => ({
			at,
			text: parts(({ to }) => to === at)
				.map((part) => PARTS[part].again)
				.join(' ')
		})),
		...notes.map(({ at, text }) => ({ at, text: escape(text) }))
	].sort((a, b) => a.at - b.at);
}

const stepsOfWork = ({ from, to, message }: PlannedWork): Step[] => [
	{
		at: from,
		text: `We closed the site for planned maintenance.${message ? ` ${escape(message)}` : ''}`
	},
	...(to ? [{ at: to, text: 'We opened the site again.' }] : [])
];

/** Each step with its time, and its day too where that isn't `today`. */
function timeline(steps: Step[], today: string, { time, day }: Clock): string {
	const items = steps.map(
		({ at, text }) =>
			`<li><time class="muted" datetime="${new Date(at).toISOString()}">${day(at) === today ? '' : `${day(at)}, `}${time(at)}</time><p>${text}</p></li>`
	);
	return `<ol class="steps">${items.join('')}</ol>`;
}

function happening(record: StatusRecord, reader: Clock): string {
	const open = <T extends Span>(spans: T[]) => spans.filter(({ to }) => !to);
	const steps = [
		...open(record.problems).flatMap(stepsOf),
		...open(record.maintenance).flatMap(stepsOfWork)
	].sort((a, b) => b.at - a.at);
	if (!steps.length) return '';
	return `<div class="panel"><section><div class="head"><h2>What's happening</h2></div>${timeline(steps, reader.day(record.checkedAt), reader)}<p class="muted">If the app is already on your device, it still runs games there without internet.</p></section></div>`;
}

/** Silences shorter than this would only fill the list. */
const TOLD_SILENCE = 10 * MINUTE;

/** Everything that is over, each opening to its steps (Trevor, 2026-12-26: "Allow collapsing between events and sub events"). */
function history(record: StatusRecord, reader: Clock, first: number): string {
	const ended = [
		...record.problems.map((problem) => ({
			...problem,
			title: problem.title
				? escape(problem.title)
				: headline(
						STATUS_PARTS.filter((part) => problem.down.some((each) => each.part === part)),
						'was'
					),
			steps: stepsOf(problem)
		})),
		...record.maintenance.map((work) => ({
			...work,
			title: 'Planned maintenance',
			steps: stepsOfWork(work)
		})),
		...record.unknown
			.filter(({ from, to }) => to! - from >= TOLD_SILENCE)
			.map((silence) => ({
				...silence,
				title: "Our checks didn't run",
				steps: [{ at: silence.from, text: "We don't know how the site was doing after this." }]
			}))
	]
		.filter(({ to }) => to && to > first)
		.sort((a, b) => b.from - a.from);
	const items = ended.map(
		(each) =>
			`<li><details id="e${each.from}"><summary><h3>${each.title}</h3><p class="muted">${when(each, reader)}</p>${icon('caret')}</summary>${timeline(each.steps, reader.day(each.from), reader)}</details></li>`
	);
	const none =
		record.since > first
			? `Nothing has gone wrong since we started checking on ${reader.day(record.since)}.`
			: `Nothing has gone wrong in the last ${STATUS_DAYS} days.`;
	return `<section><div class="head"><h2>History</h2></div>${
		items.length
			? `<ul class="history">${items.join('')}</ul>`
			: `<p class="empty muted">${none}</p>`
	}</section>`;
}

function now(record: StatusRecord | undefined, unsure: boolean, { timeAndZone }: Clock) {
	const down = record ? downNow(record) : [];
	const closed = record?.maintenance.some(({ to }) => !to);
	const [kind, mark, title] = unsure
		? (['unsure', 'bad', "We can't tell right now"] as const)
		: closed
			? (['closed', 'work', "We're down for maintenance"] as const)
			: down.length
				? (['wrong', 'bad', headline(down, 'is')] as const)
				: (['good', 'ok', 'Everything is working'] as const);
	const checked = record
		? `${unsure ? 'Last checked' : 'Checked'} at ${timeAndZone(record.checkedAt)}. We check every minute.`
		: "Our checks haven't started yet.";
	return {
		kind,
		title,
		html: `<div class="now ${kind}">${icon(mark)}<div><h1>${title}</h1><p class="muted">${checked}</p></div></div>`
	};
}

export function statusPage(
	record: StatusRecord | undefined,
	at: number,
	zone: string,
	nonce: string
): string {
	const reader = clock(zone);
	const unsure = !record || at - record.checkedAt > SILENT_AFTER;
	const top = now(record, unsure, reader);
	const starts = dayStarts(at, zone, STATUS_DAYS);
	const rest = record
		? `${unsure ? '' : happening(record, reader)}<div class="panel">${uptime(partReports(record, starts), starts, top.kind, reader)}${history(record, reader, starts[0])}</div>`
		: '';
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Whether ${APP_NAME} is working, and how it has been doing.">
<meta name="theme-color" content="#140b0b">
<title>${top.title} · ${APP_NAME}</title>
<link rel="icon" href="${TAB_ICON}">
<style nonce="${nonce}">${STYLE}</style>
<script nonce="${nonce}">${SCRIPT}</script>
</head>
<body>
<div class="page">
<header>${LOGO}<div class="go"><a class="button" href="mailto:${BRAND.supportEmail}?subject=${encodeURIComponent('Problem report')}">${icon('report')}Report a problem</a><a class="button main" href="${SITE_URL}/">${icon('open')}Open the app</a></div></header>
<main>${top.html}${rest}</main>
</div>
</body>
</html>`;
}
