/**
 * The viewer panel on a Twitch channel (plan M227): the streamed game's script, votes and players.
 * It listens to what the streamer's device sends through Twitch, reads what Twitch kept for whoever
 * comes later, and asks no other server for anything: the characters' pictures are files of its own.
 */
import { APP_NAME, BRAND } from '../../src/lib/core/brand.ts';
import { FIXED_COLORS } from '../../src/lib/core/themes/team-colors.ts';
import {
	PANEL_STALE_MS,
	panelIconFile,
	readPanel,
	type PanelGame
} from '../../src/lib/core/twitch/panel.ts';
import { element, linkOut } from './dom.ts';
import { followTheme, twitchExt } from './twitch-ext.ts';
import { WORDS } from './words.ts';

const SITE = `https://${BRAND.domain}`;
const TABS = ['script', 'votes', 'players'] as const;
type Tab = (typeof TABS)[number];

const panel = document.querySelector('#panel')!;
let game: PanelGame | undefined;
let tab: Tab = 'script';
/** A game with no board has only its players to show. */
const tabsOf = ({ party }: PanelGame): readonly Tab[] => (party === undefined ? TABS : ['players']);
/** Where each tab was scrolled to, kept as the game goes on. */
const scrolled: Partial<Record<Tab, number>> = {};

const empty = (text: string) => element('p', { class: 'none' }, text);

function nameOf(number: number): string {
	return game?.seats.find((seat) => seat.number === number)?.name ?? WORDS.player(number);
}

/** None for one added to the app since this version of the panel. */
function picture(icon: string): HTMLImageElement {
	const made = element('img', { src: panelIconFile(icon), alt: '', loading: 'lazy' });
	made.addEventListener('error', () => made.remove());
	return made;
}

function scriptList({ script }: PanelGame): Node[] {
	if (!script) return [empty(WORDS.noScript)];
	return [
		element('h2', {}, script.name),
		...script.characters.map(({ name, ability, tone, icon }) =>
			element(
				'article',
				{
					class: 'character',
					style: tone && `--tone: var(--${tone}); --on-tone: var(--on-${tone})`
				},
				element('span', { class: 'disc' }, icon && picture(icon)),
				element('h3', {}, name),
				ability && element('p', {}, ability)
			)
		)
	];
}

function votesList({ votes }: PanelGame): Node[] {
	if (!votes.length) return [empty(WORDS.noVotes)];
	return votes.map(({ seat, when, votes: count, needed }) =>
		element(
			'div',
			{ class: 'row' },
			element('strong', {}, nameOf(seat)),
			element('span', { class: 'muted' }, when),
			count !== undefined &&
				element(
					'span',
					{ class: 'end' },
					needed === undefined ? WORDS.count(count) : WORDS.countOf(count, needed)
				)
		)
	);
}

function playersList({ seats, guess }: PanelGame): Node[] {
	return [
		...(guess ? [element('h2', {}, guess), element('p', { class: 'muted' }, WORDS.how)] : []),
		...seats.map(({ number, dead, share }) =>
			element(
				'div',
				{ class: dead ? 'row dead' : 'row', style: share ? `--share: ${share}%` : undefined },
				element('span', { class: 'muted number' }, String(number)),
				element('strong', {}, nameOf(number)),
				dead && element('span', { class: 'muted' }, WORDS.dead),
				share !== undefined && element('span', { class: 'end' }, WORDS.share(share))
			)
		)
	];
}

const LISTS: Record<Tab, (shown: PanelGame) => Node[]> = {
	script: scriptList,
	votes: votesList,
	players: playersList
};

function tabButton(id: Tab, selected: boolean): HTMLButtonElement {
	const button = element(
		'button',
		{ type: 'button', role: 'tab', id: `tab-${id}`, 'aria-selected': String(selected) },
		WORDS[id]
	);
	button.addEventListener('click', () => {
		tab = id;
		draw();
		document.querySelector<HTMLElement>(`#tab-${id}`)?.focus();
	});
	return button;
}

function draw(): void {
	const list = document.querySelector('#list');
	if (list) scrolled[list.getAttribute('data-tab') as Tab] = list.scrollTop;
	const made = element('footer', {}, linkOut(SITE, WORDS.madeWith(APP_NAME)));
	if (!game) {
		panel.replaceChildren(empty(WORDS.noGame), made);
		return;
	}
	const tabs = tabsOf(game);
	const open = tabs.includes(tab) ? tab : tabs[0];
	const living = game.seats.filter((seat) => !seat.dead).length;
	const shown = element(
		'div',
		{
			id: 'list',
			role: 'tabpanel',
			tabindex: '0',
			'aria-labelledby': `tab-${open}`,
			'data-tab': open
		},
		...LISTS[open](game)
	);
	panel.replaceChildren(
		element(
			'header',
			{},
			element('strong', {}, game.party ?? game.phase),
			element(
				'span',
				{ class: 'muted' },
				game.party === undefined ? WORDS.alive(living) : WORDS.playing(game.seats.length)
			)
		),
		element(
			'div',
			{ role: 'tablist', class: 'tabs' },
			...tabs.map((id) => tabButton(id, id === open))
		),
		shown,
		made
	);
	shown.scrollTop = scrolled[open] ?? 0;
}

/** What came last is drawn, whichever is read first. */
let newest = 0;
let hiding: ReturnType<typeof setTimeout> | undefined;
/** `kept`: read as the panel opened, so perhaps old. What is heard live is new, whatever its clock. */
async function show(text: string | undefined, kept = false): Promise<void> {
	const turn = ++newest;
	const read = await readPanel(text);
	if (turn !== newest) return;
	const age = kept && read ? Math.max(0, Date.now() - read.at) : 0;
	game = age < PANEL_STALE_MS ? read : undefined;
	clearTimeout(hiding);
	if (game)
		hiding = setTimeout(() => {
			game = undefined;
			draw();
		}, PANEL_STALE_MS - age);
	draw();
}

for (const [name, colour] of Object.entries(FIXED_COLORS))
	document.documentElement.style.setProperty(name, colour);
draw();
followTheme();
twitchExt?.configuration.onChanged(() => {
	// Once something has been sent, what was kept as the panel opened is older.
	if (!newest) void show(twitchExt?.configuration.broadcaster?.content, true);
});
twitchExt?.listen('broadcast', (_target, _type, message) => void show(message));
