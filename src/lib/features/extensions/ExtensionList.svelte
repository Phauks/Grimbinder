<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { Extension } from './extensions.ts';

	/** Every extension, each a link to its own page; `current` is the one open beside the list. */
	interface Props {
		extensions: readonly Extension[];
		current?: Extension['id'];
	}
	let { extensions, current }: Props = $props();
</script>

<nav aria-label={t('extensions.title')} data-testid="extensions-list" {@attach moreGlow}>
	{#each extensions as { id, path, name, line, icon } (id)}
		<a class="row" href={resolve(path)} aria-current={current === id ? 'page' : undefined}>
			<span class={['mark', id]}><Icon name={icon} /></span>
			<span class="words">
				<span class="name">{t(name)}</span>
				<span class="line">{t(line)}</span>
			</span>
			{#if !current}<span class="chevron"><Icon name="forward" /></span>{/if}
		</a>
	{/each}
</nav>

<style>
	nav {
		display: grid;
		align-content: start;
		min-block-size: 0;
		overflow-y: auto;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-block-end: 1px solid var(--border);
		border-inline-start: calc(0.3 * var(--u)) solid transparent;
		color: inherit;
		text-decoration: none;
	}
	.row:hover,
	.row[aria-current] {
		background: var(--surface-selected);
	}
	.row[aria-current] {
		border-inline-start-color: var(--heading);
	}
	.mark {
		display: grid;
		place-items: center;
		inline-size: calc(3.5 * var(--u));
		block-size: calc(3.5 * var(--u));
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--heading);
		font-size: 1.6em;
	}
	/* A service people know by its colour has it behind its mark. */
	.discord {
		border-color: transparent;
		background: var(--discord-mark);
		color: var(--on-service-mark);
	}
	.twitch {
		border-color: transparent;
		background: var(--twitch-mark);
		color: var(--on-service-mark);
	}
	.words {
		display: grid;
	}
	.name {
		font-weight: 700;
	}
	.line {
		color: var(--on-surface-muted);
	}
	.chevron {
		display: inline-flex;
		color: var(--on-surface-muted);
	}
</style>
