<script lang="ts">
	import {
		MOST_STAT,
		MOST_STATS,
		STAT_NAME_LENGTH
	} from '#lib/core/data/ruleset/parts/playerStats.ts';
	import type { PlayerStat } from '#lib/core/model/player-stats.ts';
	import { fieldLabel, modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AddRow from '#lib/ui/primitives/AddRow.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import { changedStat, newStat, STAT_ICONS } from './stat-edit.ts';

	/**
	 * The numbers a game keeps for each player (its `playerStats` part, Trevor, 2026-12-24): each
	 * with its icon and name, what everyone starts with, when it goes up by itself, what happens
	 * to a player who runs out, and who sees it. Its id in the file is made here and never shown.
	 */
	interface Props {
		/** The part as the file or its game has it. */
		value: unknown;
		onChange: (stats: readonly PlayerStat[]) => void;
	}

	let { value, onChange }: Props = $props();

	const stats = $derived(Array.isArray(value) ? (value as Partial<PlayerStat>[]) : []);
	const label = (field: string) => fieldLabel('playerStats', field);
	const set = (i: number, change: Partial<PlayerStat>) =>
		onChange(stats.map((s, n) => (n === i ? changedStat(s, change) : (s as PlayerStat))));

	const SEEN = $derived([
		{ value: 'everyone', label: modeLabel('value', 'everyone') },
		{ value: 'player', label: t('modes.stats.ownPlayer') },
		{ value: 'host', label: t('modes.stats.hostOnly') }
	]);
	const AT_ZERO = ['nothing', 'die'].map((v) => ({ value: v, label: modeLabel('value', v) }));
	const gain = (n: number) => (n ? `+${n}` : t('common.none'));

	/** The stat whose icon is being chosen. */
	let choosing = $state.raw<{ index: number; anchor: HTMLElement }>();
	const icons = $derived.by(() => {
		const now = choosing && stats[choosing.index]?.icon;
		return now && !STAT_ICONS.includes(now) ? [now, ...STAT_ICONS] : STAT_ICONS;
	});
</script>

<div class="stats" data-testid="stats-part">
	{#each stats as stat, i (stat.id ?? i)}
		{@const path = `game.playerStats[${i}]`}
		{@const name = stat.name || t('modes.stats.one')}
		<section data-path={path} data-testid="stat-card">
			<div class="top">
				<button
					type="button"
					class="icon"
					aria-label={t('modes.stats.icon', { name })}
					aria-haspopup="dialog"
					data-path="{path}.icon"
					onclick={(e) => (choosing = { index: i, anchor: e.currentTarget })}>{stat.icon}</button
				>
				<div class="name" data-path="{path}.name">
					<TextField
						label={label('name')}
						hideLabel
						value={stat.name ?? ''}
						maxlength={STAT_NAME_LENGTH}
						oninput={(text) => set(i, { name: text })}
					/>
				</div>
				<DeleteButton
					label={t('modes.stats.remove', { name })}
					onclick={() => onChange(stats.filter((_, n) => n !== i) as PlayerStat[])}
				/>
			</div>
			<div class="set">
				<BuilderRow label={label('start')} path="{path}.start">
					<NumberSelect
						label={label('start')}
						hideLabel
						max={stat.most ?? MOST_STAT}
						value={stat.start ?? 0}
						onchange={(start) => set(i, { start })}
					/>
				</BuilderRow>
				<BuilderRow label={label('most')} path="{path}.most">
					<NumberSelect
						label={label('most')}
						hideLabel
						min={1}
						max={MOST_STAT}
						value={stat.most ?? MOST_STAT}
						onchange={(most) => set(i, { most })}
					/>
				</BuilderRow>
				<BuilderRow label={label('atZero')} path="{path}.atZero">
					<Select
						label={label('atZero')}
						hideLabel
						value={stat.atZero ?? 'nothing'}
						options={AT_ZERO}
						onChange={(v) => set(i, { atZero: v as PlayerStat['atZero'] })}
					/>
				</BuilderRow>
				{#each ['eachDay', 'eachNight'] as const as when (when)}
					<BuilderRow label={label(when)} path="{path}.{when}">
						<NumberSelect
							label={label(when)}
							hideLabel
							max={stat.most ?? MOST_STAT}
							format={gain}
							value={stat[when] ?? 0}
							onchange={(n) => set(i, { [when]: n || undefined })}
						/>
					</BuilderRow>
				{/each}
				<BuilderRow label={label('seen')} path="{path}.seen">
					<Select
						label={label('seen')}
						hideLabel
						value={stat.seen ?? 'everyone'}
						options={SEEN}
						onChange={(v) => set(i, { seen: v as PlayerStat['seen'] })}
					/>
				</BuilderRow>
			</div>
		</section>
	{/each}
	<AddRow
		label={t('modes.stats.add')}
		disabled={stats.length >= MOST_STATS}
		onclick={() => onChange([...(stats as PlayerStat[]), newStat(stats)])}
	/>
</div>

<Popover
	bind:open={() => !!choosing, (open) => !open && (choosing = undefined)}
	title={label('icon')}
	anchor={choosing?.anchor}
	wide
>
	{#if choosing}
		{@const { index } = choosing}
		<ChoiceGroup
			label={label('icon')}
			hideLabel
			layout="row"
			value={stats[index]?.icon ?? ''}
			options={icons.map((icon) => ({ value: icon, label: icon }))}
			onChange={(icon) => {
				set(index, { icon });
				choosing = undefined;
			}}
		>
			{#snippet item(option)}<span class="choice">{option.label}</span>{/snippet}
		</ChoiceGroup>
	{/if}
</Popover>

<style>
	.stats {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	section {
		display: grid;
		gap: var(--space-1);
		padding-bottom: var(--space-3);
		border-bottom: 1px solid var(--border); /* px-ok: hairline */
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.icon {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--button-radius);
		background: var(--surface-raised);
		font-size: 1.4rem;
		cursor: pointer;
	}
	.choice {
		display: inline-grid;
		place-items: center;
		min-width: 1.5em;
		font-size: 1.15em;
	}
	/* Three to a row, two where the card is narrow. */
	.set {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-1) var(--space-3);
	}
	@container builder (max-width: 30rem) {
		.set {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
