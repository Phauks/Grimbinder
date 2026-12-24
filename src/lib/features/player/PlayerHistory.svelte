<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { PublicHistory, PublicStage } from '#lib/core/sync/public-history.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import NominationRow from '#lib/features/nomination-vote/NominationRow.svelte';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * The game so far as the town saw it, in a player's pane (Trevor, 2026-12-23): each day and
	 * night, the newest first, with its nominations and votes, who was executed or exiled and who
	 * died. Read only, and only what the room sends every phone (PublicHistory), so the
	 * Storyteller's player view shows exactly the same.
	 */
	interface Props {
		seats: readonly Pick<PublicSeat, 'seatId' | 'seatNumber' | 'playerName'>[];
		history: PublicHistory;
	}

	let { seats, history }: Props = $props();

	/** Names by a seat's place in `history.seats`: a seat with no player by its number. */
	const names = $derived(
		history.seats.map((id): PlayerName => {
			const seat = seats.find((s) => s.seatId === id);
			if (!seat) return t('player.history.gone');
			return seat.playerName ?? t('common.seat', { number: seat.seatNumber });
		})
	);

	// One drop-down of players, as the Storyteller's History has.
	let chosen = $state<string[]>([]);
	const about = (...at: (number | undefined)[]) =>
		chosen.length === 0 || at.some((i) => i !== undefined && chosen.includes(history.seats[i]));

	interface Row {
		at: number;
		text: string;
	}
	/** A stage's nominations, then who else it changed: all as the filter has them. */
	function shownOf(stage: PublicStage) {
		const rows = (at: readonly number[], text: string): Row[] =>
			at.filter((i) => about(i)).map((i) => ({ at: i, text }));
		const day = stage.kind === 'day' ? stage : undefined;
		const nominations = (day?.nominations ?? []).filter(({ by, of, votes }) =>
			about(by, of, ...(votes?.hands ?? []))
		);
		// A nomination that ended in the execution says so itself.
		const said = new Set(
			day?.nominations.filter((n) => n.result === 'executed').map((n) => n.of) ?? []
		);
		return {
			nominations,
			rows: [
				...rows(day?.executed.filter((i) => !said.has(i)) ?? [], t('day.announce.executed')),
				...rows(day?.exiled ?? [], t('day.announce.exiled')),
				...rows(stage.died, t('player.history.died')),
				...rows(stage.revived, t('player.history.revived'))
			],
			quiet: stage.kind === 'night' && stage.died.length === 0
		};
	}
	const stages = $derived(
		history.stages
			.map((stage) => ({
				title: phaseText(stage),
				...shownOf(stage)
			}))
			.reverse()
	);
</script>

<div class="player-history" data-testid="player-history">
	<div class="filter">
		<Select
			label={t('player.history.filter')}
			hideLabel
			multiple
			values={chosen}
			onValuesChange={(v) => (chosen = v)}
			placeholder={t('player.history.everyone')}
			options={history.seats.map((id, i) => ({ value: id, label: names[i] }))}
			>{#snippet item(option)}<PlayerBadge name={option.label} />{/snippet}</Select
		>
	</div>
	{#each stages as { title, nominations, rows, quiet } (title)}
		<Collapsible {title} count={nominations.length + rows.length}>
			<ol>
				{#each nominations as { by, of, votes, secret, result }, i (i)}
					<li>
						<NominationRow
							by={by === undefined ? undefined : names[by]}
							votes={votes && { ...votes, voters: votes.hands.map((at) => ({ name: names[at] })) }}
							{secret}
							{result}
						>
							{#snippet who()}<PlayerBadge name={names[of]} />{/snippet}
						</NominationRow>
					</li>
				{/each}
				{#each rows as { at, text }, i (i)}
					<li class="row"><PlayerBadge name={names[at]} /> {text}</li>
				{/each}
				{#if quiet && !chosen.length}
					<li class="row">{t('player.history.nobodyDied')}</li>
				{:else if !nominations.length && !rows.length}<NoneState
						as="li"
						icon="history"
						text={t('none.changes')}
					/>{/if}
			</ol>
		</Collapsible>
	{:else}<NoneState icon="history" text={t('none.changes')} fill />{/each}
</div>

<style>
	.player-history {
		display: grid;
		gap: var(--space-2);
	}
	/* One fixed row, so filtering never moves the list (Trevor). */
	.filter {
		display: flex;
		align-items: center;
		height: calc(var(--tap-target) + var(--space-2));
		border-bottom: var(--border-width) solid var(--border);
	}
	.filter > :global(*) {
		flex: 1;
		min-width: 0;
	}
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: var(--border-width) solid var(--border);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.375em;
		box-sizing: border-box;
		min-height: var(--tap-target);
		padding: var(--space-1) var(--space-2);
	}
</style>
