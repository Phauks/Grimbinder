<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A round card or a power in words: what it is, its name, what it does, and its button. */
	interface Props {
		kind: string;
		name: string;
		about: string;
		children?: Snippet;
	}

	let { kind, name, about, children }: Props = $props();
</script>

<div class="text" data-testid="trick-text">
	<span class="kind">{kind}</span>
	<h3>{name}</h3>
	<p>{about}</p>
	{@render children?.()}
</div>

<style>
	.text {
		display: grid;
		justify-items: start;
		gap: var(--space-1);
	}
	.kind {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	h3,
	p {
		margin: 0;
	}
	h3 {
		font-family: var(--font-heading);
		font-size: 1.15rem;
	}
</style>
