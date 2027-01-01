/**
 * The panel's page in a streamer's Twitch dashboard: how to connect it, and a made-up game to see it
 * with. The app itself sends every real game, so there is nothing to choose here.
 */
import { APP_NAME, BRAND } from '../../src/lib/core/brand.ts';
import { packPanel, type PanelGame } from '../../src/lib/core/twitch/panel.ts';
import { element, linkOut } from './dom.ts';
import { sampleGame } from './sample.ts';
import { followTheme, twitchExt } from './twitch-ext.ts';
import { WORDS } from './words.ts';

const twitchReady: (() => void)[] = [];
const said = element('p', { role: 'status', class: 'muted' });

async function put(game: PanelGame, done: string): Promise<void> {
	const text = await packPanel(game);
	twitchExt?.configuration.set('broadcaster', '1', text);
	twitchExt?.send('broadcast', 'text/plain', text);
	said.textContent = done;
}

const button = (text: string, press: () => Promise<void>): HTMLButtonElement => {
	// Twitch takes nothing until it has said whose channel this is.
	const made = element('button', { type: 'button', disabled: '' }, text);
	made.addEventListener('click', () => void press());
	twitchReady.push(() => made.removeAttribute('disabled'));
	return made;
};

document.querySelector('#config')!.append(
	element('h1', {}, WORDS.setUp),
	element('ol', {}, ...WORDS.steps(APP_NAME).map((step) => element('li', {}, step))),
	linkOut(`https://${BRAND.domain}/extensions/twitch`, WORDS.open(APP_NAME)),
	element('h2', {}, WORDS.try),
	element('p', { class: 'muted' }, WORDS.tryHow),
	element(
		'div',
		{ class: 'buttons' },
		button(WORDS.showSample, () => put(sampleGame(), WORDS.shown)),
		button(WORDS.clearSample, () => put({ at: 0, seats: [], votes: [] }, WORDS.cleared))
	),
	said
);
followTheme();
twitchExt?.onAuthorized(() => twitchReady.forEach((ready) => ready()));
