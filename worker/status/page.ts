/**
 * The status page as one HTML document (M207, "A: Day by day"). Nothing in it comes from the app's
 * own site: its letters, logo and icons travel with this Worker. The times are the reader's own.
 * With the page open, a small script asks for it again each minute, or when Refresh is pressed.
 */
import { APP_NAME, BRAND, SITE_URL } from '../../src/lib/core/brand.ts';
import {
	downNow,
	partReports,
	SILENT_AFTER,
	STATUS_DAYS,
	STATUS_PARTS,
	type DayState,
	type Span,
	type StatusRecord
} from '../../src/lib/core/status/status.ts';
import { LOGO_ART } from '../../src/lib/core/logo/logo-art.ts';
import { litPath } from '../../src/lib/core/logo/moon-light.ts';
import { dayStarts } from './days.ts';
import { DAY_DIALOG, dayDetails } from './day-details.ts';
import { icon } from './icons.ts';
import { SCRIPT } from './script.ts';
import {
	clock,
	escape,
	percent,
	stepsOf,
	stepsOfSilence,
	stepsOfWork,
	timeline,
	TOLD_SILENCE,
	when,
	type Clock
} from './steps.ts';
import { DAY_WORDS, headline, PARTS, PLANNED, SILENCE } from './words.ts';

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
.now > .icon { width: 3.5rem; height: 3.5rem; }
.now > div { min-width: 23rem; }
.good > .icon { color: var(--ok); }
.wrong > .icon { color: var(--bad); }
.closed > .icon, .unsure > .icon { color: var(--muted); }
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
.row { display: grid; grid-template-columns: 14rem minmax(0, 1fr) 4.5rem; align-items: center; gap: 1rem; padding-block: .6rem; }
.row + .row:not(.foot) { border-top: 1px solid var(--line); }
.foot { padding-block: 0; color: var(--muted); font-size: .85rem; }
.who { display: grid; gap: .1rem; }
.state { display: flex; align-items: center; gap: .35em; color: var(--muted); font-size: .9rem; }
.state.wrong { color: var(--ink); font-weight: 600; }
.bars { display: flex; height: 2.75rem; margin-inline: -.075rem; }
.bars button { flex: 1; min-width: 0; padding: .325rem .075rem; border: 0; background: none; cursor: pointer; touch-action: manipulation; }
.bars i { display: block; height: 100%; border-radius: .15rem; }
.bars button:hover i { filter: brightness(1.35); }
.bars button:focus-visible { outline: none; }
.bars button:focus-visible i { outline: .15rem solid var(--heading); outline-offset: .1rem; }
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
dialog { width: min(32rem, 100vw - 2rem); height: min(24rem, 100dvh - 2rem); padding: 0; border: 1px solid var(--line); border-radius: .75rem; background: var(--raised); color: var(--ink); }
dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
dialog::backdrop { background: rgb(0 0 0 / .6); }
dialog header { flex-wrap: nowrap; align-items: start; padding: .75rem .5rem .75rem 1rem; border-bottom: 1px solid var(--line); }
dialog footer { display: flex; justify-content: space-between; gap: .5rem; padding: .75rem 1rem; border-top: 1px solid var(--line); }
dialog h2 { font-size: 1.25rem; }
.about { display: grid; align-content: start; gap: 1rem; padding: 1rem; overflow-y: auto; }
.sum { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.sum span { display: inline-flex; align-items: center; gap: .5rem; font-weight: 600; }
.sum .none, .sum .planned { color: var(--muted); }
.sum .ok .icon { color: var(--ok); }
.sum .some .icon { color: var(--some); }
.sum .bad .icon { color: var(--bad); }
.event { display: grid; gap: .35rem; padding-top: 1rem; border-top: 1px solid var(--line); }
button { font: inherit; color: inherit; }
button.button { border: 0; background: none; cursor: pointer; font-size: .95rem; font-weight: 600; }
button.button:disabled { opacity: .4; cursor: default; }
button.button:focus-visible { outline: .15rem solid var(--heading); outline-offset: .15rem; }
.button.refresh { flex: none; width: 2.75rem; padding: 0; }
[aria-busy] .icon { animation: turn .6s linear infinite; }
@keyframes turn { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { [aria-busy] .icon { animation: none; opacity: .4; } }
.button.x { flex: none; width: 2.75rem; padding: 0; box-shadow: none; }
[data-step="-1"] .icon { transform: rotate(90deg); }
[data-step="1"] .icon { transform: rotate(-90deg); }
@media (max-width: 40rem) {
	.logo { height: 4.5rem; }
	.go { width: 100%; }
	.go .button { flex: 1 1 auto; white-space: nowrap; }
	.now { padding-block: .5rem; }
	.now > div { flex: 1; min-width: 0; }
	h1 { font-size: 1.6rem; }
	.row { grid-template-columns: minmax(0, 1fr) auto; gap: .5rem .75rem; }
	.bars, .ends { grid-column: 1 / -1; }
	.bars { grid-row: 2; margin-inline: -.045rem; }
	.bars button { padding-inline: .045rem; }
	.foot > :first-child, .foot > .figure { display: none; }
	dialog { width: 100vw; max-width: none; height: min(28rem, 85dvh); margin-bottom: 0; border-width: 1px 0 0; border-radius: .75rem .75rem 0 0; }
	summary { grid-template-columns: minmax(0, 1fr) auto; }
	summary p { grid-area: 2 / 1; }
	summary .icon { grid-area: 1 / 2 / 3; }
}
@media (max-width: 23rem) { .go { flex-wrap: wrap; } }`;

function uptime(
	record: StatusRecord,
	starts: number[],
	kind: ReturnType<typeof now>['kind'],
	reader: Clock
): string {
	const reports = partReports(record, starts);
	const seen = new Set(reports.flatMap(({ days }) => days.map(({ state }) => state)));
	const key = (Object.keys(DAY_WORDS) as DayState[])
		.filter((state) => state !== 'none' || seen.has(state))
		.map((state) => `<span><i class="${state}"></i>${DAY_WORDS[state]}</span>`)
		.join('');
	const rows = reports.map((report) => {
		const { part, down, days, uptime: share } = report;
		const count = (state: DayState) => days.filter((each) => each.state === state).length;
		const told = (['ok', 'some', 'bad', 'planned', 'none'] as const)
			.filter(count)
			.map((state) => `${DAY_WORDS[state]}: ${count(state)} days`)
			.join(', ');
		const state =
			kind === 'unsure'
				? '<span class="state">No data</span>'
				: kind === 'closed'
					? `<span class="state closed">${icon('work')}Maintenance</span>`
					: down
						? `<span class="state wrong">${icon('bad')}Down</span>`
						: `<span class="state good">${icon('ok')}Working</span>`;
		const { bars, details } = dayDetails(record, report, starts, reader);
		return `<div class="row"><div class="who"><strong>${PARTS[part].name}</strong>${state}</div><div class="bars" role="group" aria-label="${PARTS[part].name}. ${told}" data-part="${PARTS[part].name}">${bars}</div><strong class="figure">${percent(share)}</strong>${details}</div>`;
	});
	return `<section><div class="head"><h2>Uptime</h2><div class="key">${key}</div></div>${rows.join('')}<div class="row foot"><div></div><div class="ends"><span>${STATUS_DAYS} days ago</span><span>Today</span></div><div class="figure">${STATUS_DAYS} days</div></div></section>`;
}

function happening(record: StatusRecord, reader: Clock): string {
	const open = <T extends Span>(spans: T[]) => spans.filter(({ to }) => !to);
	const steps = [
		...open(record.problems).flatMap(stepsOf),
		...open(record.maintenance).flatMap(stepsOfWork)
	].sort((a, b) => b.at - a.at);
	if (!steps.length) return '';
	return `<div class="panel"><section><div class="head"><h2>What's happening</h2></div>${timeline(steps, reader.day(record.checkedAt), reader)}<p class="muted">Games on one device still work if you already have the app.</p></section></div>`;
}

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
			title: PLANNED,
			steps: stepsOfWork(work)
		})),
		...record.unknown
			.filter(({ from, to }) => to! - from >= TOLD_SILENCE)
			.map((silence) => ({
				...silence,
				title: SILENCE,
				steps: stepsOfSilence(silence)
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
			? `No events since ${reader.day(record.since)}.`
			: `No events in the last ${STATUS_DAYS} days.`;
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
		? (['unsure', 'bad', 'Status unknown'] as const)
		: closed
			? (['closed', 'work', 'Down for maintenance'] as const)
			: down.length
				? (['wrong', 'bad', headline(down, 'is')] as const)
				: (['good', 'ok', 'Everything is working'] as const);
	const checked = record
		? `${unsure ? 'Last checked' : 'Checked'} at ${timeAndZone(record.checkedAt)}. Updates every minute.`
		: "Checks haven't started yet.";
	return {
		kind,
		title,
		html: `<div class="now ${kind}">${icon(mark)}<div><h1>${title}</h1><p class="muted" role="status">${checked}</p></div><button class="button refresh" id="refresh" type="button" title="Refresh" aria-label="Refresh">${icon('refresh')}</button></div>`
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
		? `${unsure ? '' : happening(record, reader)}<div class="panel">${uptime(record, starts, top.kind, reader)}${history(record, reader, starts[0])}</div>`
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
${DAY_DIALOG}
</body>
</html>`;
}
