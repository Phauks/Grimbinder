<script lang="ts">
	import type { ShownTag } from '#lib/core/sync/public-games.ts';
	import { tagText } from './public-game-text.ts';

	/**
	 * A game's tags as quiet outlines (`shownTags`: who it is for first); `one` shows the first and
	 * how many more, for a row.
	 */
	let { tags, one = false }: { tags: readonly ShownTag[]; one?: boolean } = $props();
	const shown = $derived(one ? tags.slice(0, 1) : tags);
</script>

<span class="tags" class:one
	>{#each shown as tag (tag)}<span class="tag">{tagText(tag)}</span
		>{/each}{#if shown.length < tags.length}<span class="more">+{tags.length - shown.length}</span
		>{/if}</span
>

<style>
	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3em;
	}
	/* In a row, the first tag ends in an ellipsis rather than run into the next column. */
	.tags.one {
		flex-wrap: nowrap;
		min-inline-size: 0;
		max-inline-size: 100%;
	}
	.one .tag {
		min-inline-size: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.one .more {
		flex: none;
	}
	.tag {
		padding: 0.1em 0.6em;
		color: var(--on-surface-muted);
		border-radius: var(--radius-full);
		border: 0.0625rem solid var(--border);
		font-size: 0.8rem;
		white-space: nowrap;
	}
	.more {
		color: var(--on-surface-muted);
		font-size: 0.8rem;
	}
</style>
