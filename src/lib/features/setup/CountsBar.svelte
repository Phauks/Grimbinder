<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { SeatedType } from '#lib/core/data/types.ts';
	import { gameDealtTypes } from '#lib/core/rules/setup/distribution.ts';
	import { joinsGame, shownGroups, typeOrder } from '#lib/core/data/ruleset/ports.ts';
	import { type SetupAnalysis } from '#lib/core/rules/setup/setup.ts';
	import { typePlural } from '#lib/features/reference/game-words.svelte.ts';
	import { typeTone } from '#lib/core/data/character-type.ts';
	import GlossaryText from '#lib/features/glossary/GlossaryText.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import SetupTable from './SetupTable.svelte';

	interface Props {
		analysis: SetupAnalysis;
		/** Travellers selected. */
		travellers: number;
		/** The Travellers allowed when a special rule puts some in the bag (Stowed Away). */
		travellerLimits?: { min: number; max: number };
		/**
		 * In a game (the Script tab's Players section): only the numbers this table plays with,
		 * everyone first, then each type's count from the sheet and any setup change the town
		 * knows of (Trevor, 2026-10-27). Nothing chosen is shown.
		 */
		game?: boolean;
		/** The most players the script is made for (Teensyville: 6), for the setup sheet. */
		maxPlayers?: number;
	}

	let { analysis, travellers, travellerLimits, game = false, maxPlayers }: Props = $props();
	/** The game's type that joins beyond the table (Travellers), if it has one. */
	const joinsType = $derived(
		typeOrder(analysis.ruleset).find((type) => joinsGame(analysis.ruleset, type))
	);

	const travellersOk = $derived(
		travellerLimits
			? travellers >= travellerLimits.min && travellers <= travellerLimits.max
			: travellers === analysis.travellers
	);
	const travellersExpected = $derived(
		travellerLimits
			? range(
					Array.from(
						{ length: travellerLimits.max - travellerLimits.min + 1 },
						(_, i) => travellerLimits.min + i
					)
				)
			: String(analysis.travellers)
	);

	/**
	 * Tapping a type's count shows where it comes from (Trevor, 2026-10-20): the setup sheet's
	 * count, each change to it, and what is expected and chosen. One popover for all four.
	 * Tapping the open one's cell again closes it (Trevor, 2026-10-28). In a game, everyone's
	 * count opens the whole setup sheet in the same popover (Trevor, 2026-10-28).
	 */
	let infoOpen = $state(false);
	let infoType = $state<SeatedType | 'players'>('townsfolk');
	let infoAnchor = $state<HTMLElement>();
	function showInfo(type: SeatedType | 'players', anchor: HTMLElement) {
		if (infoOpen && infoAnchor === anchor) {
			infoOpen = false;
			return;
		}
		infoType = type;
		infoAnchor = anchor;
		infoOpen = true;
	}

	/**
	 * One cell for each group the game shows, in its order, always in place: one a setup change
	 * may add too (Ultimate Werewolf's Vampires). A type shown with another counts in that
	 * group's cell (its Minion and Sorceress with the Werewolves; Trevor, 2026-12-18).
	 */
	const cells = $derived.by(() => {
		const dealt = gameDealtTypes(analysis.ruleset);
		const seated = (type: string): type is SeatedType => dealt.includes(type);
		return shownGroups(analysis.ruleset)
			.filter((g): g is { type: SeatedType; members: string[] } => seated(g.type))
			.map(({ type, members }) => {
				const counted = members.filter(seated);
				return {
					type,
					chosen: counted.reduce((sum, m) => sum + analysis.chosen[m], 0),
					expected: sums(counted.map((m) => analysis.expected[m])),
					ok: counted.every((m) => analysis.expected[m].includes(analysis.chosen[m]))
				};
			});
	});

	/** The types a cell counts: its own and any shown with it. */
	function cellMembers(type: SeatedType): SeatedType[] {
		const group = shownGroups(analysis.ruleset).find((g) => g.type === type);
		const dealt = gameDealtTypes(analysis.ruleset);
		return (group?.members ?? [type]).filter((m): m is SeatedType => dealt.includes(m));
	}

	/** Every total of one value from each list, in order. */
	function sums(lists: readonly (readonly number[])[]): number[] {
		let out = [0];
		for (const list of lists) out = [...new Set(out.flatMap((a) => list.map((b) => a + b)))];
		return out.sort((a, b) => a - b);
	}

	function range(values: readonly number[]): string {
		if (values.length === 1) return String(values[0]);
		const contiguous = values.every((v, i) => i === 0 || v === values[i - 1] + 1);
		return contiguous ? `${values[0]}–${values.at(-1)}` : values.join(` ${t('setup.or')} `);
	}
</script>

<!--
	Chosen against expected for each type; every cell keeps its size whatever the numbers.
	Each seated type's cell is a button that opens where its count comes from.
-->
<div class="counts" class:game data-testid={game ? 'game-counts' : 'setup-counts'}>
	{#if game}
		<button
			type="button"
			class="cell everyone"
			data-type-band="fill"
			data-ok=""
			aria-haspopup="dialog"
			title={t('setup.sheet')}
			data-testid="count-info-players"
			onclick={(event) => showInfo('players', event.currentTarget)}
		>
			<span class="label">{t('setup.players')}</span>
			<span class="value"
				><span class="chosen" data-testid="count-players">{analysis.players}</span></span
			>
		</button>
	{/if}
	{#each cells as cell (cell.type)}
		{@const type = cell.type}
		{@const ok = game || cell.ok}
		<button
			type="button"
			class="cell"
			data-type={type}
			data-type-band={typeTone(type, analysis.ruleset)}
			data-ok={ok ? '' : undefined}
			aria-haspopup="dialog"
			title={t('setup.countInfo', { type: typePlural(type) })}
			data-testid="count-info-{type}"
			onclick={(event) => showInfo(type, event.currentTarget)}
		>
			<span class="label">{typePlural(type)}</span>
			{#if game}
				<span class="value"
					><span class="chosen" data-testid="count-{type}">{range(cell.expected)}</span></span
				>
			{:else}
				<span class="value"
					><span class="chosen" data-testid="count-{type}">{cell.chosen}</span><span class="of"
						>/ {range(cell.expected)}</span
					></span
				>
			{/if}
		</button>
	{/each}
	{#if joinsType !== undefined}
		<div
			class="cell"
			data-type={joinsType}
			data-type-band={typeTone(joinsType, analysis.ruleset)}
			data-ok={game || travellersOk ? '' : undefined}
		>
			<span class="label">{typePlural(joinsType)}</span>
			<span class="value"
				><span class="chosen" data-testid="count-{joinsType}">{travellers}</span>{#if !game}<span
						class="of">/ {travellersExpected}</span
					>{/if}</span
			>
		</div>
	{/if}
</div>

<Popover
	bind:open={infoOpen}
	title={infoType === 'players' ? t('setup.sheet') : typePlural(infoType)}
	anchor={infoAnchor}
>
	{#if infoType === 'players'}
		<!-- The dealt players' column: Travellers aren't on the sheet. -->
		<div class="sheet" data-testid="count-sheet">
			<SetupTable players={analysis.dealt} {maxPlayers} ruleset={analysis.ruleset} />
		</div>
	{:else}
		{@const type = infoType}
		{@const cell = cells.find((c) => c.type === type)}
		{@const members = cellMembers(type)}
		{@const reasons = members.flatMap((m) => analysis.reasons[m])}
		<div class="why" data-testid="count-info">
			<p class="row">
				<span>{t('setup.countInfo.sheet', { players: analysis.dealt })}</span><span class="n"
					>{members.reduce((sum, m) => sum + analysis.base[m], 0)}</span
				>
			</p>
			{#if reasons.length}
				<ul class="reasons">
					{#each reasons as reason (reason)}<li>
							<GlossaryText text={reason} />
						</li>{/each}
				</ul>
			{/if}
			<p class="row">
				<span>{t('setup.countInfo.expected')}</span><span class="n"
					>{range(cell?.expected ?? analysis.expected[type])}</span
				>
			</p>
			{#if !game}<p class="row">
					<span>{t('setup.countInfo.chosen')}</span><span class="n"
						>{cell?.chosen ?? analysis.chosen[type]}</span
					>
				</p>{/if}
		</div>
	{/if}
</Popover>

<style>
	.counts {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: var(--space-1);
		margin: 0;
	}
	.cell {
		display: grid;
		justify-items: center;
		padding: var(--space-1);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		box-shadow: inset 0 0 0 2px var(--accent);
		text-align: center;
	}
	.cell[data-ok] {
		box-shadow: none;
	}
	/* Each type's box in its tokens' colour (Trevor, 2026-10-31, "B · Band"); a count that
	   doesn't match yet is ringed in gold, which reads on the blue and red alike (Trevor:
	   "make the warnings a different color perhaps, like gold"). */
	.cell[data-type-band] {
		background: var(--type-band);
		color: var(--on-type-band);
		box-shadow: inset 0 0 0 3px var(--count-warn);
	}
	.cell[data-type-band][data-ok] {
		box-shadow: var(--button-ring);
	}
	.label {
		font-size: 0.72rem;
		opacity: 0.85;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}
	.value {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.chosen {
		font-weight: 700;
		font-size: 1.1rem;
	}
	.of {
		margin-inline-start: 0.2em;
		font-size: 0.8rem;
		opacity: 0.8;
	}
	/* In a game every number is in a box (Trevor, 2026-10-27), on any sheet background. */
	.counts.game {
		grid-template-columns: repeat(6, minmax(0, 1fr));
	}
	.game .cell {
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.game .label {
		font-size: 0.66rem;
	}
	/* A type's cell opens its count's popup; it looks as the Travellers' does. */
	button.cell {
		min-width: 0;
		border: 0;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	/* The popover is narrower than the sheet's own section: a slimmer type column keeps "15+"
	   on one line. */
	.sheet :global(th[scope='row']) {
		width: 5em;
	}
	.sheet :global(thead th) {
		white-space: nowrap;
	}
	.why {
		display: grid;
		gap: var(--space-1);
		min-width: calc(14 * var(--u));
		font-size: 0.9rem;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		margin: 0;
	}
	.n {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.reasons {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding-inline-start: 1.2em;
		opacity: 0.9;
	}
</style>
