<script lang="ts">
	import { inPanel } from '#lib/ui/layout/panel.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import SetupTable from './SetupTable.svelte';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import { MAX_SELECT_PLAYERS, MIN_SELECT_PLAYERS } from './selection.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * The player count with its drop-down and the setup sheet under it, where tapping a column
	 * picks that count. Shared by character selection and a mode's New game (Trevor, 2026-10-17).
	 */
	interface Props {
		players: number;
		onChange: (players: number) => void;
		min?: number;
		max?: number;
		/** The sheet's heading, and the section's name; one per town names its town. */
		title?: string;
		/** Where the sheet's open state is kept; each town keeps its own. */
		storageKey?: string;
		testid?: string;
		/** The most players the script is made for (Teensyville: 6); more are greyed out. */
		maxPlayers?: number;
		/** The game whose setup table is shown; Blood on the Clocktower's when not given. */
		ruleset?: Ruleset;
	}

	let {
		players,
		onChange,
		min = MIN_SELECT_PLAYERS,
		max = MAX_SELECT_PLAYERS,
		title,
		storageKey = 'setup:sheet',
		testid = 'player-count',
		maxPlayers,
		ruleset
	}: Props = $props();

	function set(n: number) {
		const next = Math.min(max, Math.max(min, n));
		// Warns once on the way past the script's limit, never blocks.
		if (maxPlayers !== undefined && next > maxPlayers && players <= maxPlayers)
			toast(t('setup.tooManyPlayers'), t('setup.tooManyPlayersFor', { max: maxPlayers }));
		onChange(next);
	}
	const joined = inPanel();
</script>

<section class="controls" class:joined aria-label={title ?? t('setup.players')}>
	<!-- One line (Trevor, 2026-10-18): the Setup sheet toggle, then Players beside its count. -->
	<Collapsible title={title ?? t('setup.sheet')} level={3} {storageKey}>
		{#snippet aside()}
			<div class="players">
				<span aria-hidden="true">{t('setup.players')}</span>
				<NumberSelect
					value={players}
					label={t('setup.players')}
					hideLabel
					{min}
					{max}
					onchange={set}
					{testid}
				/>
			</div>
		{/snippet}
		<SetupTable {players} onPick={set} {maxPlayers} {ruleset} />
	</Collapsible>
</section>

<style>
	/* A card like the setup check's, so the page's sections share one look. */
	.controls {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0;
		padding: var(--space-1) var(--space-3) var(--space-2);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	/* Inside a panel: one of its sections, with no box of its own. */
	.joined {
		padding-inline: var(--panel-inset);
		border-radius: 0;
		background: none;
	}
	.players {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
</style>
