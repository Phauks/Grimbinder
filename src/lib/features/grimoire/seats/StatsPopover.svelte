<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { changeForEveryone, playerStatsOf } from '#lib/core/model/player-stats.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import StatRows from './StatRows.svelte';

	/**
	 * A player's stats, opened by pressing the numbers under their name on the board (Trevor,
	 * 2026-12-24: "choosing them changes them"), and the same change for everyone in play at
	 * once, which is one step in History.
	 */
	interface Props {
		grimoire: Grimoire;
		/** The seat whose numbers were pressed, and where they are; none while closed. */
		at: { seatId: SeatId; anchor: HTMLElement } | undefined;
	}

	let { grimoire, at = $bindable() }: Props = $props();

	const game = $derived(grimoire.game);
	const seat = $derived(at && game.seats[at.seatId]);
	const title = $derived(
		at && seat
			? (seat.playerName ?? t('common.seat', { number: game.seating.indexOf(at.seatId) + 1 }))
			: ''
	);
	const stats = $derived(playerStatsOf(game));

	let everyone = $state(false);
	let chosen = $state<string>();
	const stat = $derived(stats.find((s) => s.id === chosen) ?? stats[0]);
	let by = $state(1);
	/** Every change but none, the largest rise first to read as the numbers do. */
	const changes = $derived(
		stat ? Array.from({ length: 2 * stat.most + 1 }, (_, i) => i - stat.most).filter((n) => n) : []
	);
	const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

	function startEveryone() {
		at = undefined;
		by = 1;
		everyone = true;
	}
	function changeEveryone() {
		if (!stat) return;
		const changed = changeForEveryone(game, stat, by);
		if (changed.length) grimoire.run({ type: 'SetStats', changes: changed });
	}
</script>

<Popover
	bind:open={() => !!seat, (open) => !open && (at = undefined)}
	{title}
	anchor={at?.anchor}
	opener={at?.anchor.closest('button') ?? undefined}
>
	{#if at && seat}
		<div class="rows" data-testid="stats-popover">
			<StatRows {grimoire} seatId={at.seatId} />
			<div class="all">
				<Button icon="players" onclick={startEveryone}>{t('player-stats.everyone')}</Button>
			</div>
		</div>
	{/if}
</Popover>

<ConfirmDialog bind:open={everyone} title={t('player-stats.everyone')} onConfirm={changeEveryone}>
	{#if stat}
		<div class="change">
			<Select
				label={t('player-stats.which')}
				value={stat.id}
				options={stats.map((s) => ({ value: s.id, label: `${s.icon} ${s.name}` }))}
				onChange={(id) => (chosen = id)}
			/>
			<NumberSelect
				label={t('player-stats.by')}
				min={-stat.most}
				max={stat.most}
				values={changes}
				format={signed}
				bind:value={by}
			/>
		</div>
	{/if}
</ConfirmDialog>

<style>
	.rows {
		display: grid;
		gap: var(--space-2);
	}
	.all {
		display: grid;
		padding-top: var(--space-2);
		border-top: 1px solid var(--border); /* px-ok: a hairline divider */
	}
	.change {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
	}
</style>
