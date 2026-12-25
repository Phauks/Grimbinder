<script lang="ts">
	import type { Snippet } from 'svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';

	/**
	 * The band over one entry of a list on a Game designer card (a night step, a team, a role):
	 * its name and its delete button, with the entry's settings under it.
	 */
	interface Props {
		name: string;
		/** Where the entry is in the file (`setup.daySteps[0]`). */
		path: string;
		removeLabel: string;
		onRemove: () => void;
		/** Something still needs it, so it stays. */
		locked?: boolean;
		/** Buttons before Delete. */
		children?: Snippet;
	}
	let { name, path, removeLabel, onRemove, locked = false, children }: Props = $props();
</script>

<div class="entry" data-path={path}>
	<span class="name">{name}</span>
	<span class="end">
		{@render children?.()}
		<DeleteButton label={removeLabel} disabled={locked} onclick={onRemove} />
	</span>
</div>

<style>
	.entry {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--surface-hover);
		font-weight: 600;
	}
	.name {
		overflow-wrap: anywhere;
	}
	.end {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		margin-inline-start: auto;
	}
</style>
