<script lang="ts">
	import {
		CHEESE_MAX_PLAYERS,
		CHEESE_MIN_PLAYERS,
		FALL_MOUSE_MIN_PLAYERS,
		followerCount,
		setupProblem,
		type CheeseSetup
	} from '#lib/core/one-night/cheese-thief.ts';
	import type { Snippet } from 'svelte';
	import type { CheeseTableSetup } from '#lib/core/one-night/cheese-party.ts';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import ClockField from './ClockField.svelte';
	import { cheeseThief } from './cheese-game.svelte.ts';
	import PlayedOn from './PlayedOn.svelte';

	/**
	 * Cheese Thief's own first screen, after New game picked the game (Trevor, 2026-12-18): how
	 * the table plays, the players (`seats`: names typed on one phone, or who joined the room),
	 * the roles (one Thief, the rest Sleepyheads, the Fall Mouse if wanted) and the day clock,
	 * then the deal.
	 */
	interface Props {
		players: readonly string[];
		seats: Snippet;
		/** Why the game can't start beyond its setup, such as a room that didn't open. */
		problem?: string;
		onstart: (setup: CheeseTableSetup) => void;
	}

	let { players, seats, problem: roomProblem, onstart }: Props = $props();
	const last = cheeseThief.lastSetup();
	let fallMouse = $state(last.fallMouse);
	let clockSeconds = $state(last.clockSeconds ?? 0);

	const setup = $derived<CheeseSetup>({ players, fallMouse, clockSeconds });
	const problem = $derived(roomProblem ? undefined : setupProblem(setup));
	const count = $derived(players.length);
	const FOLLOWER_LINES = [
		'one-night.followers.none',
		'one-night.followers.one',
		'one-night.followers.two'
	] as const;

	const problemText = $derived(
		roomProblem ??
			(problem === 'players'
				? t('one-night.problem.players', {
						game: t('one-night.cheeseThief'),
						least: CHEESE_MIN_PLAYERS,
						most: CHEESE_MAX_PLAYERS
					})
				: problem === 'fallMouse'
					? t('one-night.problem.fallMouse')
					: problem
						? t(`word-games.problem.${problem}`)
						: undefined)
	);
</script>

<PlayedOn game="cheese-thief" />
{@render seats()}
<PageSection title={t('one-night.roles')}>
	<p class="line">{t('one-night.cheeseDeal')}</p>
	<p class="line" data-testid="cheese-followers">
		{t(FOLLOWER_LINES[followerCount(Math.max(count, CHEESE_MIN_PLAYERS))])}
	</p>
	<Toggle
		label={t('one-night.fallMouse')}
		description={t('one-night.fallMouseLine')}
		checked={fallMouse}
		disabled={count < FALL_MOUSE_MIN_PLAYERS && !fallMouse}
		onChange={(v) => (fallMouse = v)}
	/>
</PageSection>
<ClockField bind:seconds={clockSeconds} />
<SetupProblem
	problem={problemText}
	label={t('one-night.deal')}
	onstart={() => onstart({ fallMouse, clockSeconds })}
/>

<style>
	.line {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
	}
</style>
