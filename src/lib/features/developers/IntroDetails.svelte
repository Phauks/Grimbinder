<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { IntroPage } from './intro.ts';

	/** One page of Introduction (intro.ts). */
	interface Props {
		page: IntroPage;
	}
	let { page }: Props = $props();
</script>

<div class="page" data-testid="api-intro">
	<h2>{page.title}</h2>
	{#each page.parts as part, i (i)}
		<section class:titled={part.title}>
			{#if part.title}<h3>{part.title}</h3>{/if}
			{#if part.text}<p>{part.text}</p>{/if}
			{#if part.code}<code class="box">{part.code}</code>{/if}
			{#if part.steps}
				<ol>
					{#each part.steps as step (step)}<li><span>{step}</span></li>{/each}
				</ol>
			{/if}
			{#if part.rows}
				<dl>
					{#each part.rows as [name, means] (name)}
						<div>
							<dt>{name}</dt>
							<dd>{means}</dd>
						</div>
					{/each}
				</dl>
			{/if}
			{#if part.link}
				<div>
					{#if part.link === '/changelog'}
						<Button variant="quiet" icon="history" href={resolve('/changelog')}
							>{t('shell.changelog')}</Button
						>
					{:else if part.link === '/account/webhooks'}
						<Button variant="accent" icon="api" href={resolve('/account/webhooks')}
							>{t('webhooks.open')}</Button
						>
					{:else}
						<Button variant="accent" icon="lock" href={resolve('/account/api-keys')}
							>{t('developers.openKeys')}</Button
						>
					{/if}
				</div>
			{/if}
		</section>
	{/each}
</div>

<style>
	.page,
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.titled:not(h2 + *) {
		padding-top: var(--space-3);
		border-top: 1px solid var(--border);
	}
	h2,
	h3,
	p,
	dl,
	dd {
		margin: 0;
	}
	h3 {
		font-size: 1.05rem;
	}
	.box {
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		overflow-wrap: anywhere;
	}
	ol {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
		counter-reset: step;
	}
	li {
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		counter-increment: step;
	}
	li::before {
		content: counter(step);
		display: grid;
		place-items: center;
		height: 2rem;
		border: 1px solid var(--heading);
		border-radius: 50%;
		color: var(--heading);
		font-weight: 700;
	}
	/* The names as wide as the longest, so what they mean lines up. */
	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
	}
	dl div {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		column-gap: var(--space-4);
		padding-block: var(--space-3);
		border-top: 1px solid var(--border);
	}
	dl div:last-child {
		border-bottom: 1px solid var(--border);
	}
	dt {
		font-weight: 700;
	}
</style>
