/** What admins are emailed about the server's load (load-check.ts): when it starts, and when it is over. */
import { APP_NAME, SITE_URL } from '../src/lib/core/brand.ts';
import type { LoadFigures, LoadPartId } from '../src/lib/core/protocol/admin/load-protocol.ts';
import { isMonthly, type LoadWarning } from '../src/lib/core/protocol/admin/load-warnings.ts';
import { utcText } from '../src/lib/core/text/dates.ts';
import { designed, type Email } from './account/email.ts';

const PARTS: Record<LoadPartId, string> = {
	games: 'online games',
	accounts: 'accounts',
	workshop: 'the Workshop',
	status: 'the status page',
	other: 'part of the app'
};
/** The parts that are more than one thing. */
const MANY: readonly (LoadPartId | undefined)[] = ['games', 'accounts'];

const count = (n: number) => Math.round(n).toLocaleString('en');
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} seconds`;
const millions = (n: number) => `${(n / 1_000_000).toFixed(1).replace('.0', '')} million`;
const capital = (words: string) => words[0].toUpperCase() + words.slice(1);

/** What is wrong, in a few words with no capital: "online games are slow", or "were". */
function nameOf(warning: LoadWarning, over = false): string {
	const { kind, part } = warning;
	const who = part ? PARTS[part] : 'the website';
	const many = MANY.includes(part);
	const is = over ? (many ? 'were' : 'was') : many ? 'are' : 'is';
	if (kind === 'slow') return `${who} ${is} slow`;
	if (kind === 'failing') return `${who} ${is} failing`;
	if (kind === 'busiest') return `${who} ${is} close to the request limit`;
	if (kind === 'memory') return `${who} ${is} close to the memory limit`;
	const what = kind === 'month-requests' ? 'requests' : 'writes';
	return `this month’s Cloudflare ${what} are ${warning.have > warning.of ? 'over' : 'close to'} the limit`;
}

function detailOf(warning: LoadWarning): string {
	const since = `since ${new Date(warning.since).toUTCString().slice(17, 22)} UTC`;
	if (warning.kind === 'slow')
		return `1 in 20 answers has taken over ${seconds(warning.slowMs)} ${since}.`;
	if (warning.kind === 'failing')
		return `${count(warning.failed)} of ${count(warning.requests)} answers have failed ${since}.`;
	const { have, of } = warning;
	if (warning.kind === 'busiest')
		return `The busiest one gets ${count(have)} requests a second. It can take about ${count(of)}.`;
	if (warning.kind === 'memory') return `The fullest one uses ${count(have)} of its ${of} MB.`;
	return `The Cloudflare plan includes ${millions(of)} a month for all its projects together, and ${millions(have)} are used. More cost extra.`;
}

const OPEN = {
	button: 'Open the Server page',
	url: `${SITE_URL}/server`,
	lead: 'Open the Server page:'
} as const;

export function loadWarningEmail(
	to: string,
	warning: LoadWarning,
	totals: { requests: number; failed: number },
	month: LoadFigures['month']
): Email {
	const name = nameOf(warning);
	const facts: [string, string][] = isMonthly(warning)
		? [
				[
					'By this app',
					count(warning.kind === 'month-requests' ? month.requests.app : month.writes.app)
				]
			]
		: [
				['Requests in 15 minutes', count(totals.requests)],
				['Failed', count(totals.failed)]
			];
	return designed(to, {
		subject: `${APP_NAME}: ${name}`,
		preview: detailOf(warning),
		heading: capital(name),
		blocks: [
			{ text: detailOf(warning) },
			{ facts },
			OPEN,
			{
				note: isMonthly(warning)
					? 'You won’t get another email about this until next month.'
					: 'We’ll email you again when it’s over.'
			}
		]
	});
}

export function loadOverEmail(to: string, warning: LoadWarning): Email {
	const name = nameOf(warning, true);
	return designed(to, {
		subject: `${APP_NAME}: it’s over, ${name}`,
		preview: 'The server is keeping up again.',
		heading: 'The server is keeping up again',
		blocks: [
			{
				facts: [
					['What happened', capital(name)],
					['Started', utcText(warning.since)]
				]
			},
			OPEN
		]
	});
}
