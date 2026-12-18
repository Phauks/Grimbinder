<script lang="ts">
	import type { Snippet } from 'svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { SourceLink } from '#lib/core/modes/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModeValue from './ModeValue.svelte';

	/**
	 * The About rows of a game, game mode or special rule: its description, authors and sources,
	 * then any rows of its own (`children`). One look on New game, where the game's card and the
	 * Game mode card read the same (Trevor, 2026-12-18, option A), and in the inspector.
	 * `compact` keeps every row to one line but the description, which wraps so it reads whole.
	 */
	interface Props {
		description: string | undefined;
		authors?: readonly SourceLink[];
		sources: readonly SourceLink[];
		compact?: boolean;
		testid?: string;
		children?: Snippet;
	}

	let { description, authors = [], sources, compact = false, testid, children }: Props = $props();
</script>

<dl class="about" class:compact data-testid={testid}>
	<div class="row">
		<dt>{t('modes.description')}</dt>
		<dd data-testid="inspect-about">
			{#if description}{description}{:else}<NoneState inline />{/if}
		</dd>
	</div>
	<div class="row">
		<dt>{t('modes.authors')}</dt>
		<dd data-testid="inspect-authors">
			{#each authors as author (author.title + author.url)}<span class="item"
					><ModeValue field="author" value={author} /></span
				>{:else}<NoneState inline />{/each}
		</dd>
	</div>
	<div class="row">
		<dt>{t('modes.sources')}</dt>
		<dd>
			{#each sources as source (source.url)}<span class="item"
					><ModeValue field="source" value={source} /></span
				>{:else}<NoneState inline />{/each}
		</dd>
	</div>
	{@render children?.()}
</dl>

<style>
	.about {
		display: grid;
		margin: 0;
	}
	.about > :global(.row) {
		display: grid;
		grid-template-columns: minmax(6rem, 1fr) minmax(0, 3fr);
		gap: var(--space-3);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--border);
	}
	.about > :global(.row:last-child) {
		border-bottom: 0;
	}
	.item + .item::before {
		content: ', ';
	}
	.about :global(dt) {
		color: var(--on-surface-muted);
	}
	.about :global(dd) {
		margin: 0;
		min-width: 0;
	}
	.compact dd:not([data-testid='inspect-about']) {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
