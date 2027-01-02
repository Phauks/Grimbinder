<script lang="ts">
	import type { TableView } from '#lib/core/elections/game.ts';
	import {
		cardsOf,
		trackPowers,
		type ElectionRules,
		type Power
	} from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ElectionCard from './ElectionCard.svelte';
	import { powerPicture, WIN_PICTURE } from './election-pictures.ts';
	import { cardName, powerName, questsName, sideOfCard, teamName } from './election-words.ts';

	/**
	 * The boards an election game is played on (Trevor, 2027-01-02, picked "A: players round the
	 * table"): one for each card, whose places hold the cards enacted and show the power each one
	 * left gives at this table size; or one for the quests, with each one's team size until its
	 * result lies on it. Everyone sees them, so they hold only what the table does. A place is
	 * `--slot` wide, which whoever draws them gives.
	 */
	interface Props {
		rules: ElectionRules;
		table: Pick<TableView, 'quests' | 'enacted'>;
		/** How many play: some tracks' powers go by it. */
		players: number;
	}

	let { rules, table, players }: Props = $props();

	const tracks = $derived(rules.election.policies?.tracks ?? []);
	const veto = $derived(rules.election.policies?.veto);
	const questsPlayed = $derived(table.quests.filter((q) => q.result).length);
	const longest = $derived(Math.max(table.quests.length, ...tracks.map((track) => track.length)));
	const winners = (card: string) =>
		teamName(rules, cardsOf(rules).find((c) => c.id === card)?.alignment ?? '');
	/** What a place still to fill says: its power, and that a veto opens there. */
	function says(card: string, i: number, power: Power | null, alone: boolean): string {
		const opens = veto?.card === card && i === veto.from - 1;
		if (power)
			return opens
				? t('elections.powerAndVeto', { power: powerName(rules, power) })
				: powerName(rules, power);
		return opens ? t('elections.vetoOpens') : alone ? cardName(rules, card) : '';
	}
</script>

{#if table.quests.length}
	<div
		class="board"
		style:--across={longest}
		role="group"
		aria-label={questsName(rules)}
		data-testid="election-quests"
	>
		{#each table.quests as quest, i (i)}
			<span
				class="place"
				data-filled={quest.result ? true : undefined}
				data-next={i === questsPlayed || undefined}
				data-testid="election-quest-{i}"
			>
				{#if quest.result}
					<ElectionCard {rules} card={quest.result} />
				{:else}
					<span class="size">{quest.size}</span>
					{#if quest.fails > 1}<small>{t('elections.failsNeeded', { count: quest.fails })}</small
						>{/if}
				{/if}
			</span>
		{/each}
	</div>
{/if}
{#each tracks as track (track.card)}
	{@const filled = table.enacted[track.card] ?? 0}
	{@const spare = longest - track.length}
	<div
		class="board"
		style:--across={longest}
		role="group"
		aria-label={cardName(rules, track.card)}
		data-side={sideOfCard(rules, track.card)}
		data-testid="election-track-{track.card}"
	>
		{#each trackPowers(rules, track.card, players) as power, i (i)}
			<span
				class="place"
				data-filled={i < filled || undefined}
				data-next={i === filled || undefined}
			>
				{#if i < filled}
					<ElectionCard {rules} card={track.card} />
				{:else if i === track.length - 1}
					<img src={WIN_PICTURE} alt="" />
					<span>{t('elections.wins', { team: winners(track.card) })}</span>
				{:else}
					{#if power}<img src={powerPicture(rules, power)} alt="" />{/if}
					<!-- A place that gives nothing says whose it is, where no other room does. -->
					<span class:faint={!power}>{says(track.card, i, power, !spare)}</span>
				{/if}
			</span>
		{/each}
		{#if spare}<span class="title" style:grid-column="span {spare}"
				>{cardName(rules, track.card)}</span
			>{/if}
	</div>
{/each}

<style>
	.board {
		--gap: calc(var(--slot) * 0.06);
		display: grid;
		grid-template-columns: repeat(var(--across), var(--slot));
		gap: var(--gap);
		width: max-content;
		padding: calc(var(--slot) * 0.08);
		border-radius: calc(var(--slot) * 0.1);
		background: var(--game-board);
		box-shadow:
			inset 0 0 0 0.08rem var(--game-board-line),
			var(--piece-shadow);
		forced-color-adjust: none;
		color: var(--game-board-ink);
	}
	.place {
		box-sizing: border-box;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 0.1rem;
		min-width: 0;
		aspect-ratio: var(--card-shape, 5 / 7);
		overflow: hidden;
		border: 0.08rem dashed var(--game-board-line);
		border-radius: 8% / 5.7%;
		background: var(--game-board-place);
		font-size: max(0.6rem, calc(var(--slot) * 0.13));
		line-height: 1.1;
		text-align: center;
		hyphens: auto;
	}
	[data-side='good'] > .place {
		background: var(--game-board-good);
	}
	[data-side='evil'] > .place {
		background: var(--game-board-evil);
	}
	.place[data-filled] {
		display: block;
		overflow: visible;
		border: 0;
		background: none;
	}
	.place[data-next] {
		border: 0.14rem solid var(--accent);
	}
	img {
		width: calc(var(--slot) * 0.38);
		height: calc(var(--slot) * 0.38);
	}
	.faint {
		opacity: 0.7;
	}
	small {
		font-size: 1em;
		font-weight: 700;
	}
	.size {
		font-family: var(--font-heading);
		font-size: calc(var(--slot) * 0.42);
		font-weight: 700;
		line-height: 1;
	}
	.title {
		display: grid;
		place-items: center;
		min-width: 0;
		font-family: var(--font-heading);
		font-size: max(0.7rem, calc(var(--slot) * 0.19));
		font-weight: 700;
		line-height: 1.1;
		text-align: center;
	}
</style>
