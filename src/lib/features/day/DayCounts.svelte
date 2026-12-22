<script lang="ts">
	import type { Alignment } from '#lib/core/data/index.ts';
	import {
		alignmentWord,
		gameRuleset,
		gameTeamTone
	} from '#lib/features/reference/game-words.svelte.ts';
	import {
		blockThreshold,
		deadVote,
		exileThreshold,
		ghostVotesLeft,
		livingByTeam,
		type DayCount
	} from '#lib/core/rules/day/voting.ts';
	import { inPlay } from '#lib/core/model/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from './CountBadge.svelte';
	import CountDialog from './CountDialog.svelte';
	import type { DayPort } from './day-port.ts';
	import { countHighlight } from './count-highlight.svelte.ts';

	/** The day's counts, each opening how it was worked out (moved from DayPanel). */
	interface Props {
		game: DayPort;
		/** Beside the board: a count marks its seats there instead of opening (count-highlight). */
		onBoard?: boolean;
		/** Small, in a phone sheet's header beside its title (BoardPane). */
		compact?: boolean;
	}

	let { game, onBoard = false, compact = false }: Props = $props();
	/** Seats not in play yet count for nothing (Trevor, 2026-10-31). */
	const g = $derived(inPlay(game.game));

	/** Votes for the first nominee, from who is alive now (core `blockThreshold`). */
	const block = $derived(blockThreshold(g, game.characters));
	/** Living players on each team (Trevor, 2026-10-17), beside the votes badge. */
	const teams = $derived(livingByTeam(g));
	const ghostVotes = $derived(ghostVotesLeft(g, game.characters));
	const aliveLabel = $derived(t('day.aliveLabel', { count: teams.alive, total: g.seating.length }));
	const teamLabel = (team: Alignment) =>
		t('day.teamLabel', { count: teams[team] ?? 0, team: alignmentWord(team) });
	/**
	 * The game's teams when it has more than good and evil's two halves (Trevor, 2026-12-22:
	 * the alive counts include every team), as Ultimate Werewolf's Vampires.
	 */
	const many = $derived(gameRuleset().alignments.length > 2 ? gameRuleset().alignments : []);
	const ghostLabel = $derived(t('day.ghostVotesLabel', { count: ghostVotes }));
	/** Players to exile a Traveller, while a living one is in play (Trevor, 2026-10-28). */
	const exile = $derived(exileThreshold(g, game.characters));
	const votesLabel = $derived(
		[
			...(block.mostVotes
				? [t('day.count.mostVotes')]
				: block.needed === undefined
					? []
					: [t('day.votesBadgeLabel', { count: block.needed, alive: block.alive })]),
			...(exile === undefined
				? []
				: [t('day.exileLabel', { count: exile, total: g.seating.length })])
		].join('; ')
	);
	// ── How a count was worked out, from tapping it ──
	let countOpen = $state(false);
	let countShown = $state<DayCount | 'votes'>();
	let countTitle = $state('');
	function openCount(count: DayCount | 'votes', title: string) {
		// The votes needed have no seats of their own: they still open how they are worked out.
		if (onBoard && count !== 'votes') return countHighlight.toggle(count);
		countShown = count;
		countTitle = title;
		countOpen = true;
	}
	const marked = (count: DayCount) => onBoard && countHighlight.current === count;
	// The board stops marking when the counts go: the Day tab left, or the pane a sheet.
	$effect(() => {
		if (!onBoard) return;
		return () => countHighlight.clear();
	});
</script>

<!--
	One line on every phone (Trevor, 2026-10-17): living of all players, each team's
	living, ghost votes left and votes to put a nominee on the block. Numbers with icons
	or team colours; the words are in each one's accessible name.
-->
<div class="counts" data-testid="day-counts" data-compact={compact || undefined}>
	<!-- Each one opens how it was worked out (Trevor, 2026-10-19). The living as one pill: good
	     on its blue half, living of all in the middle, evil on its red half (Trevor, 2026-11-17, "B
	     Folded into living"; 2026-11-18: "we had a previous box which was like 10/12", with no
	     heart); each part still its own tap. -->
	{#if many.length > 0}
		<!-- With a third team, one segment for all and one for each team, in its colour. -->
		<span class="segments">
			<CountBadge
				kind="alive"
				pressed={marked('alive')}
				label={aliveLabel}
				testid="alive-count"
				onclick={() => openCount('alive', aliveLabel)}
				>{t('day.aliveBadge', { count: teams.alive, total: g.seating.length })}</CountBadge
			>
			{#each many as team (team.id)}
				<CountBadge
					kind="team"
					tone={gameTeamTone(team.id)}
					pressed={marked(`team:${team.id}`)}
					label={teamLabel(team.id)}
					testid="alive-{team.id}"
					onclick={() => openCount(`team:${team.id}`, teamLabel(team.id))}
					>{teams[team.id] ?? 0}</CountBadge
				>
			{/each}
		</span>
	{:else}
		<span class="teams">
			<CountBadge
				kind="good"
				pressed={marked('team:good')}
				label={teamLabel('good')}
				testid="alive-good"
				onclick={() => openCount('team:good', teamLabel('good'))}>{teams.good}</CountBadge
			>
			<CountBadge
				kind="alive"
				pressed={marked('alive')}
				label={aliveLabel}
				testid="alive-count"
				onclick={() => openCount('alive', aliveLabel)}
				>{t('day.aliveBadge', {
					count: teams.alive,
					total: g.seating.length
				})}</CountBadge
			>
			<CountBadge
				kind="evil"
				pressed={marked('team:evil')}
				label={teamLabel('evil')}
				testid="alive-evil"
				onclick={() => openCount('team:evil', teamLabel('evil'))}>{teams.evil}</CountBadge
			>
		</span>
	{/if}
	<!-- None in a game whose dead don't vote (Werewolf, Trevor 2026-12-17). -->
	{#if deadVote(g)}
		<CountBadge
			kind="ghost"
			pressed={marked('ghostVotes')}
			label={ghostLabel}
			testid="ghost-votes"
			onclick={() => openCount('ghostVotes', ghostLabel)}
			><Icon name="ghostVote" weight="fill" />{ghostVotes}</CountBadge
		>{/if}
	<!--
		Votes the first nominee needs to go on the block, from who is alive now, so a death
		mid-day updates it. Nominations and votes are not tracked, so "more than the player
		on the block" is left to the Storyteller.
	-->
	<!-- None in a game with no day vote the app counts (its day part is none), until a living
	     Traveller can be exiled. -->
	{#if block.needed !== undefined || exile !== undefined}
		<CountBadge
			kind="votes"
			label={votesLabel}
			testid="votes-needed"
			onclick={() => openCount('votes', t('day.votesTitle'))}
			>{#if exile === undefined}<Icon
					name="vote"
				/>{block.needed}{:else if block.needed === undefined}<span data-testid="exile-needed"
					><Icon name="exile" />{exile}</span
				>{:else}
				<!-- With a living Traveller the same gold badge holds the exile count too, so the row
				     keeps its five cells (Trevor, 2026-10-28, option A). -->
				<span class="pair" data-testid="exile-needed"
					><Icon name="vote" />{block.needed}<span class="split" aria-hidden="true"></span><Icon
						name="exile"
					/>{exile}</span
				>{/if}</CountBadge
		>
	{/if}
</div>

<CountDialog
	bind:open={countOpen}
	game={g}
	characters={game.characters}
	count={countShown}
	title={countTitle}
/>

<style>
	/* Two numbers in one cell: smaller icons, so it fits a phone's fifth of the row. */
	.pair {
		--icon-size: 1em;
		display: inline-flex;
		align-items: center;
		gap: 0.1em;
	}
	/* A gap between the two counts; the icons tell them apart (Trevor, 2026-10-31: no |). */
	.split {
		inline-size: 0.35em;
	}
	/*
	 * One line however narrow (Trevor, 2026-10-17): five equal cells sharing the width, the
	 * numbers shrinking only on the narrowest phones with the largest text.
	 */
	/*
	 * The living as one pill (Trevor, 2026-11-17, "B Folded into living"): the pill is drawn
	 * here, half blue, half red, each half's edge a lighter tint of its own colour (the "thin
	 * same-colour edge"); the three counts are taps on it with no fill of their own.
	 */
	.teams {
		display: flex;
		flex: 1 1 auto;
		box-sizing: border-box;
		min-width: 0;
		min-height: var(--tap-target);
		border: 1px solid transparent;
		border-radius: var(--radius-full);
		background:
			linear-gradient(to right, var(--good) 50%, var(--evil) 50%) padding-box,
			linear-gradient(to right, var(--good-text) 50%, var(--evil-text) 50%) border-box;
	}
	.teams > :global(.badge) {
		flex: 1 1 0;
		min-height: 0;
		border-width: 0;
		background: none;
	}
	/* The living on the split, as wide as its numbers: no heart, so the two halves balance
	   (Trevor, 2026-11-18: "no need for a heart icon in the middle"). */
	.teams > :global(.badge.alive) {
		flex: none;
		padding: 0 var(--space-1);
	}
	/* One pill cut into segments, each its own tap; the ends round with the pill. */
	.segments {
		display: flex;
		flex: 1 1 auto;
		min-width: 0;
		min-height: var(--tap-target);
	}
	.segments > :global(.badge) {
		flex: 1 1 0;
		border-width: 0;
		border-radius: 0;
	}
	.segments > :global(.badge.alive) {
		flex: 1 0 auto;
		background: var(--surface-selected);
		color: var(--on-surface);
	}
	.segments > :global(.badge:first-child) {
		border-start-start-radius: var(--radius-full);
		border-end-start-radius: var(--radius-full);
		padding-inline-start: var(--space-2);
	}
	.segments > :global(.badge:last-child) {
		border-start-end-radius: var(--radius-full);
		border-end-end-radius: var(--radius-full);
	}
	.counts {
		container-type: inline-size;
		display: flex;
		flex-basis: 100%;
		gap: var(--space-1);
	}
	/* In a phone sheet's header (Trevor, 2026-11-19, "B Header, compact"): each count as wide as
	   its number and the text smaller, each still a full tap target, so the header keeps its
	   height. */
	.counts[data-compact] {
		container-type: normal;
		flex-basis: auto;
		font-size: 0.8rem;
	}
	.counts[data-compact] > :global(.badge),
	.counts[data-compact] > .teams > :global(.badge),
	.counts[data-compact] > .segments > :global(.badge) {
		flex: none;
		font-size: inherit;
		padding: 0 var(--space-2);
	}
	.counts[data-compact] > .teams,
	.counts[data-compact] > .segments {
		flex: none;
	}
</style>
