<script lang="ts">
	import type { Game } from '#lib/core/model/index.ts';
	import { BusyNight } from '#lib/features/show/busy-night.svelte.ts';
	import BusyStatus from '#lib/features/show/BusyStatus.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';

	/**
	 * Keep everyone busy, over tonight's checklist (plan M236, Trevor's pick, 2026-12-31): only in a
	 * game played round one table with devices in its room (`BusyNight.offered`).
	 */
	interface Props {
		game: Game;
		disabled?: boolean;
	}

	let { game, disabled = false }: Props = $props();

	const busy = new BusyNight(() => game.gameId);
</script>

{#if busy.offered}
	<div class="busy" data-testid="busy-night">
		<Toggle
			label={t('busy.switch')}
			description={t('busy.switchLine')}
			checked={busy.on}
			{disabled}
			onChange={(on) => busy.set(on)}
		/>
		<BusyStatus {busy} {game} />
	</div>
{/if}

<style>
	.busy {
		/* The pane's side inset (StorytellerPane). */
		margin: 0 var(--pane-gutter, 0rem);
		padding-block-end: var(--space-2);
		border-block-end: var(--card-border);
	}
</style>
