<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TickButton from '#lib/ui/primitives/TickButton.svelte';

	/**
	 * One kind of notification in a NotifyTable: its name, a tick for the app's (or how many of
	 * several are on), and a gear where there is more to choose.
	 */
	interface Props {
		label: string;
		/** A second line under the name. */
		sub?: string;
		checked?: boolean;
		disabled?: boolean;
		/** Returns the promise of its saving, which the tick waits for, shown as pressed. */
		onChange?: (on: boolean) => unknown;
		/** In place of the tick: how many of several are on; null until they are read. */
		tally?: { on: number; of: number } | null;
		/** The gear's name, and what it opens. */
		gear?: string;
		onGear?: () => void;
		gearDisabled?: boolean;
		testid?: string;
	}
	let {
		label,
		sub,
		checked = false,
		disabled = false,
		onChange,
		tally,
		gear,
		onGear,
		gearDisabled = false,
		testid
	}: Props = $props();

	let moved = $state<boolean>();

	async function change(on: boolean): Promise<void> {
		moved = on;
		try {
			await onChange?.(on);
		} finally {
			moved = undefined;
		}
	}
</script>

<div class="notify-columns row" data-setting data-search-label={label} data-testid={testid}>
	<span class="what">
		<span class="name">{label}</span>
		{#if sub}<span class="sub">{sub}</span>{/if}
	</span>
	<span class="cell">
		{#if tally === undefined}
			<TickButton
				label={t('notifications.tick', { name: label, channel: t('notifications.app') })}
				checked={moved ?? checked}
				{disabled}
				onChange={(on) => void change(on)}
			/>
		{:else}
			<span class="tally" data-testid={testid && `${testid}-count`}>
				{#if tally?.of}<CountBadge count={tally.on} total={tally.of} />{:else if tally}<NoneState
						inline
					/>{/if}
			</span>
		{/if}
	</span>
	<span class="cell">
		{#if gear}<IconButton
				icon="settings"
				label={gear}
				disabled={gearDisabled}
				onclick={onGear}
			/>{/if}
	</span>
</div>

<style>
	.row {
		min-height: var(--tap-target);
		padding-block: var(--space-2);
	}
	.what {
		display: grid;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.name {
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		color: var(--heading);
		letter-spacing: 0.03em;
	}
	:global(:where(:root[data-quiet-headings])) .name:where(:not(:global([data-board-colours] *))) {
		color: var(--on-surface);
	}
	.sub,
	.tally {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	.cell {
		display: grid;
		place-items: center;
		min-height: var(--tap-target);
	}
</style>
