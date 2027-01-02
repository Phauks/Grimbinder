/** The streamed game as the viewer panel shows it (core/twitch/panel.ts), in this game's words. */
import type { StreamGame } from '#lib/core/stream/stream-protocol.ts';
import { isPanelIcon, type PanelGame, type PanelVote } from '#lib/core/twitch/panel.ts';
import { iconUrl } from '#lib/features/characters/icon-url.ts';
import { characterTone } from '#lib/features/reference/game-words.svelte.ts';
import { phaseText } from '#lib/features/reference/phase-text.ts';
import { shownScript } from '#lib/features/scripts/shown-script.ts';
import { partyName, scriptOf } from './script-answer.ts';

/** The script viewers read: names and abilities, as this device's reader sees them. */
function panelScript(game: StreamGame): PanelGame['script'] {
	const script = scriptOf(game);
	if (!script) return undefined;
	const { name, characters } = shownScript(script);
	return {
		name,
		characters: characters.map((character) => {
			// eslint-disable-next-line grim/character-display -- where viewers load it from, drawn by the panel
			const icon = iconUrl(character);
			const tone = characterTone(character);
			return {
				name: character.name,
				...(character.ability && { ability: character.ability }),
				...(tone && { tone }),
				...(icon && isPanelIcon(icon) && { icon })
			};
		})
	};
}

function phaseOf({ now }: StreamGame): string {
	if (!now) return '';
	if (now.kind === 'setup') return phaseText(now);
	return phaseText({ kind: now.kind === 'night' ? 'night' : 'day', number: now.number });
}

/** The game's nominations with the one open now, the latest first. */
export function votesWith(votes: readonly PanelVote[], game: StreamGame): PanelVote[] {
	const { vote } = game;
	const seat = vote && game.seats.find((s) => s.seatId === vote.nominee)?.number;
	if (seat === undefined) return [...votes];
	const now: PanelVote = {
		seat,
		when: phaseOf(game),
		...(vote?.votes !== undefined && { votes: vote.votes }),
		...(vote?.needed !== undefined && { needed: vote.needed })
	};
	const [last, ...before] = votes;
	const same = last?.seat === now.seat && last.when === now.when;
	return same ? [now, ...before] : [now, ...votes];
}

export function panelGame(
	game: StreamGame,
	votes: PanelVote[],
	guesses?: { title: string; shares: Record<string, number> }
): Omit<PanelGame, 'at'> {
	const script = panelScript(game);
	const phase = phaseOf(game);
	const party = partyName(game);
	return {
		...(phase && { phase }),
		...(party && { party }),
		seats: game.seats.map(({ seatId, number, name, dead }) => ({
			number,
			...(name && { name }),
			...(dead && { dead }),
			...(guesses?.shares[seatId] && { share: guesses.shares[seatId] })
		})),
		votes,
		...(guesses && { guess: guesses.title }),
		...(script && { script })
	};
}
