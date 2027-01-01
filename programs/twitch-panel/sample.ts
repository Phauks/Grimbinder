/** A made-up game, for a streamer or Twitch's reviewers to see the panel without playing one. */
import type { PanelCharacter, PanelGame } from '../../src/lib/core/twitch/panel.ts';

/** The app's own starter script, read from its game's file as the panel is built. */
declare const __SAMPLE_SCRIPT__: { name: string; characters: PanelCharacter[] };

export const sampleGame = (): PanelGame => ({
	at: Date.now(),
	phase: 'Day 2',
	guess: "Who's evil?",
	seats: [
		{ number: 1, name: 'Ana', share: 9 },
		{ number: 2, name: 'Ben', dead: true },
		{ number: 3, name: 'Cal', share: 17 },
		{ number: 4, name: 'Dev', share: 41 },
		{ number: 5, name: 'Eve', share: 6 },
		{ number: 6, name: 'Fay', share: 3 },
		{ number: 7, share: 24 },
		{ number: 8, name: 'Hal' }
	],
	votes: [
		{ seat: 4, when: 'Day 2', votes: 3, needed: 4 },
		{ seat: 2, when: 'Day 1', votes: 5, needed: 4 },
		{ seat: 7, when: 'Day 1', votes: 2, needed: 4 }
	],
	script: __SAMPLE_SCRIPT__
});
