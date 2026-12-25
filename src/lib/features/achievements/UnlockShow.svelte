<script lang="ts">
	import { untrack } from 'svelte';
	import { motionFor, type UnlockMotion } from '#lib/core/achievements/unlock-motions.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { announce } from '#lib/ui/announce.svelte.ts';
	import { achievementSets } from './achievement-sets.svelte.ts';
	import { howEarned } from './achievement-text.ts';
	import { justEarned, type JustEarned } from './just-earned.ts';
	import { countedGame, myGames } from './my-achievements.svelte.ts';
	import { setCharacters } from './set-characters.ts';
	import { itemOfSet, recount } from './share-counts.svelte.ts';
	import UnlockCard from './UnlockCard.svelte';
	import { unlocks, type UnlockCue } from './unlocks.svelte.ts';

	/**
	 * What a finished game unlocked, one card after another in the middle of the board (Trevor,
	 * 2026-12-24), with the animation this person chose. It floats over the screen and takes no
	 * presses but on the card itself, so nothing moves and every button stays in use.
	 */
	interface Card {
		id: number;
		motion: UnlockMotion;
		name: string;
		how: string;
		character?: Character;
		more?: string;
	}

	/** The most cards for one game; the last says how many more there are. */
	const MAX_CARDS = 3;
	const SHOWN_MS = 5400;
	const LEAVING_MS = 400;

	let cards = $state.raw<Card[]>([]);
	let leaving = $state(false);
	/** Where the middle of the board is, from the screen's left edge. */
	let middle = $state<number>();
	let next = 0;
	let last: UnlockMotion | undefined;
	/** Achievements already shown this visit: a game ended again after a correction says no more. */
	const said: string[] = [];

	const card = $derived(cards.at(0));

	/** The board beside a pane, else the whole window. */
	function findMiddle(): number {
		const board = document.querySelector('[data-beside] > .main')?.getBoundingClientRect();
		return board?.width ? board.left + board.width / 2 : window.innerWidth / 2;
	}

	function show(card: Omit<Card, 'id'>): void {
		cards = [...cards, { id: next++, ...card }];
	}

	function showEarned(earned: readonly JustEarned[]): void {
		const fresh = earned.filter(({ set, achievement }) => {
			const id = `${set.id}/${achievement.id}`;
			return !said.includes(id) && said.push(id);
		});
		const more = fresh.length - MAX_CARDS;
		for (const [i, { set, achievement }] of fresh.slice(0, MAX_CARDS).entries()) {
			const characters = setCharacters(set.game);
			last = motionFor(playerSettings.current.unlockMotion, last);
			show({
				motion: last,
				name: achievement.name,
				how: howEarned(achievement.check, { game: set.game, characters }),
				character: achievement.character ? characters.get(achievement.character) : undefined,
				...(more > 0 && i === MAX_CARDS - 1
					? { more: t('achievements.unlockedMore', { count: more }) }
					: {})
			});
		}
	}

	async function follow({ ended, before, tried }: UnlockCue): Promise<void> {
		if (tried) {
			// Another one tried replaces it at once.
			cards = [];
			leaving = false;
			show({
				motion: tried,
				name: t('achievements.tryName'),
				how: t('achievements.tryHow')
			});
		} else if (ended && achievementSets.list.length > 0) {
			const earned = justEarned(
				achievementSets.counted,
				await myGames(),
				ended,
				before && countedGame(before)
			);
			showEarned(earned);
			if (earned.some(({ set }) => itemOfSet(set.id))) await recount();
		}
	}

	$effect(() => {
		const cue = unlocks.cue;
		if (cue) untrack(() => void follow(cue).catch((e) => reportError(e, { area: 'history' })));
	});

	function close(): void {
		leaving = true;
	}

	// Each card stays a while, leaves, and the next one comes.
	$effect(() => {
		if (!card) return;
		if (leaving) {
			const timer = setTimeout(() => {
				leaving = false;
				cards = cards.slice(1);
			}, LEAVING_MS);
			return () => clearTimeout(timer);
		}
		middle = findMiddle();
		announce(`${t('achievements.unlocked')}: ${card.name}. ${card.how}`);
		const timer = setTimeout(close, SHOWN_MS);
		return () => clearTimeout(timer);
	});
</script>

<svelte:window onresize={() => (middle = findMiddle())} />

{#if card}
	<div class="spot" style:--middle={middle === undefined ? undefined : `${middle}px`}>
		{#key card.id}<UnlockCard {...card} {leaving} onclose={close} />{/key}
	</div>
{/if}

<style>
	.spot {
		position: fixed;
		z-index: var(--z-toast);
		inset-block-start: 46%;
		left: var(--middle, 50%);
		display: grid;
		inline-size: calc(100vw - 2 * var(--space-4));
		justify-items: center;
		transform: translate(-50%, -50%);
		perspective: 60em;
		pointer-events: none;
	}
	.spot > :global(*) {
		pointer-events: auto;
	}
</style>
