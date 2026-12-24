<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * One section of the Game designer as a card: a header band, then its settings laid side by
	 * side as the editor's width allows (Trevor, 2026-12-18: the old part form's tables were ugly,
	 * and the editor should use the space around it). Settings are `BuilderRow`s: the setting's
	 * name and file key, its guide link, and its control under them.
	 */
	interface Props {
		/** The header band's contents; left out, no band. */
		head?: Snippet;
		children: Snippet;
		/** Where it is in the file (`setup.pool`), for jumping to it from the output. */
		path?: string;
		/** A part the file leaves out: shown dimmed, every control still usable. */
		off?: boolean;
		/** Settings that are all short (a few seconds each): more of them to a row. */
		tight?: boolean;
		testid?: string;
		/** `data-part`, for a part's card. */
		part?: string;
	}

	let { head, children, path, off = false, tight = false, testid, part }: Props = $props();
</script>

<section
	class="builder-card"
	class:off
	class:tight
	data-path={path}
	data-part={part}
	data-testid={testid}
	data-off={off ? '' : undefined}
>
	{#if head}
		<header class="head">{@render head()}</header>
	{/if}
	<div class="rows">
		{@render children()}
	</div>
</section>

<style>
	.builder-card {
		container: builder / inline-size;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--panel-background);
		min-width: 0;
	}
	.head {
		padding: var(--space-1) var(--space-3);
		background: var(--surface-raised);
		border-bottom: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm) var(--radius-sm) 0 0;
		font-weight: 700;
	}
	.off .head {
		background: none;
	}
	/* Settings side by side where the editor is wide, one under another where it is not. */
	.rows {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3) var(--space-3);
	}
	.tight .rows {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
	}
	.rows:empty {
		display: none;
	}
	/* A part left out: its settings dimmed until one is used, which turns the part on. They
	   can be used as they are, so their words stay readable (4.5 to 1): the quiet ones start from
	   the full colour, or being dimmed twice made them too faint. */
	.off .rows > :global(*) {
		--on-surface-muted: var(--on-surface);

		opacity: 0.75;
	}
	.off .rows > :global(*:hover),
	.off .rows > :global(*:focus-within) {
		opacity: 1;
	}
</style>
