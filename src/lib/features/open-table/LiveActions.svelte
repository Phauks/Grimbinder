<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import { MAX_COUNT, upWords, type TableClock } from '#lib/core/open-table/live-parts.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { formatClock, isRunning } from '#lib/core/rules/day/day-timer.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/** What can be done with a die, a counter or a clock: what PieceActions shows for one. */
	interface Props {
		piece: ShownPiece;
		disabled: boolean;
		onact: (act: TableAct) => void;
	}
	let { piece, disabled, onact }: Props = $props();
	const id = $derived(piece.id);

	const COUNT_BY = [-1, 1, -10, 10] as const;
	const COUNTS = [0, 1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 100, 200, 500, 1000, 1500, 2000];
	/** In seconds. */
	const LENGTHS = [
		10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1800, 2700, 3600
	];
	const FIRST_LENGTH = 60;

	const clock = $derived(piece.clock);
	const length = $derived(
		clock?.mode === 'down' ? Math.round(clock.durationMs / 1000) : FIRST_LENGTH
	);
	function show(mode: TableClock['mode'], seconds = length) {
		onact({ do: 'clock', id, step: mode === 'down' ? { to: mode, seconds } : { to: mode } });
	}
</script>

{#if piece.die}
	{@const { die } = piece}
	<Button
		icon="roll"
		disabled={disabled || !!piece.locked}
		onclick={() => onact({ do: 'roll', id })}>{t('open-table.roll')}</Button
	>
	<Button icon="roll" {disabled} onclick={() => onact({ do: 'roll-all' })}
		>{t('open-table.rollAll')}</Button
	>
	<div class="wide">
		<Select
			label={t('open-table.sideUp')}
			value={String(die.up)}
			options={Array.from({ length: die.sides }, (_, up) => ({
				value: String(up),
				label: upWords(die, up)
			}))}
			onChange={(up) => onact({ do: 'side', id, up: Number(up) })}
			fromRoom
			disabled={disabled || !!piece.locked}
			testid="open-table-side"
		/>
	</div>
{:else if piece.counter !== undefined}
	{@const value = piece.counter}
	{#each COUNT_BY as by (by)}
		<Button
			disabled={disabled || Math.abs(value + by) > MAX_COUNT}
			onclick={() => onact({ do: 'count', id, by })}
			>{intl.number(by, { signDisplay: 'always' })}</Button
		>
	{/each}
	<div class="wide">
		<Select
			label={t('open-table.setTo')}
			value={String(value)}
			options={[...new Set([...COUNTS, value])]
				.sort((a, b) => a - b)
				.map((n) => ({ value: String(n), label: intl.number(n) }))}
			onChange={(to) => Number(to) !== value && onact({ do: 'count', id, by: Number(to) - value })}
			fromRoom
			{disabled}
			testid="open-table-set"
		/>
	</div>
{:else if clock}
	<div class="wide">
		<Select
			label={t('open-table.clockShows')}
			value={clock.mode}
			options={(['time', 'up', 'down'] as const).map((value) => ({
				value,
				label: t(`open-table.clock.${value}`)
			}))}
			onChange={(mode) => show(mode)}
			fromRoom
			{disabled}
			testid="open-table-clock-shows"
		/>
	</div>
	<div class="wide">
		<NumberSelect
			label={t('open-table.clockLength')}
			value={length}
			min={0}
			max={Math.max(length, ...LENGTHS)}
			values={LENGTHS}
			format={(seconds) => formatClock(seconds * 1000)}
			onchange={(seconds) => show('down', seconds)}
			disabled={disabled || clock.mode !== 'down'}
			testid="open-table-clock-length"
		/>
	</div>
	<Button
		icon={isRunning(clock) ? 'timerPause' : 'timerStart'}
		disabled={disabled || clock.mode === 'time'}
		onclick={() => onact({ do: 'clock', id, step: { to: isRunning(clock) ? 'pause' : 'go' } })}
		>{t(isRunning(clock) ? 'open-table.clockPause' : 'open-table.clockStart')}</Button
	>
	<Button icon="undo" disabled={disabled || clock.mode === 'time'} onclick={() => show(clock.mode)}
		>{t('open-table.clockReset')}</Button
	>
{/if}

<style>
	.wide {
		grid-column: 1 / -1;
	}
</style>
