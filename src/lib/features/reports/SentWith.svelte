<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';

	/**
	 * Everything that is sent besides the words, before it is (Trevor, 2026-10-17): the page, the
	 * build and the device, then a script, a game and problem details, crossed out while they are
	 * switched off. `children` adds rows of its own.
	 */
	interface Props {
		page: string;
		build: string;
		script?: { name: string; on: boolean };
		game?: { name: string; on: boolean };
		details?: { text: string; on: boolean };
		children?: Snippet;
	}
	let { page, build, script, game, details, children }: Props = $props();
</script>

<dl>
	<dt>{t('reports.page')}</dt>
	<dd>{page}</dd>
	<dt>{t('reports.build')}</dt>
	<dd>{build}</dd>
	<dt>{t('reports.device')}</dt>
	<dd>{navigator.userAgent}</dd>
	{@render children?.()}
	{#if script}
		<dt>{t('reports.script')}</dt>
		<dd class:excluded={!script.on} data-testid="report-script">
			{script.name || t('common.none')}
		</dd>
	{/if}
	{#if game}
		<dt>{t('reports.game')}</dt>
		<dd class:excluded={!game.on} data-testid="report-game">{game.name || t('reports.game')}</dd>
	{/if}
</dl>
{#if details}
	<!-- It scrolls, so the arrow keys need a way in. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<pre {@attach moreGlow} class:excluded={!details.on} tabindex="0">{details.text}</pre>
{/if}

<style>
	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		font-size: 0.8rem;
	}
	dl :global(dt) {
		color: var(--on-surface-muted);
	}
	dl :global(dd) {
		margin: 0;
		overflow-wrap: anywhere;
	}
	pre {
		max-height: 30vh;
		margin: var(--space-2) 0 0;
		overflow: auto;
		font-size: 0.75rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.excluded {
		opacity: 0.4;
		text-decoration: line-through;
	}
</style>
