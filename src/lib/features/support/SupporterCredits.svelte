<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CreditsShown } from '#lib/core/payments/payments-api.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import PlanMarkPill from '#lib/ui/seating/PlanMarkPill.svelte';

	/**
	 * The names Supporters chose to show, at the head of the Credits page (plan M196; Trevor,
	 * 2026-12-28: "Supporters need to get special attention", "Pictures with names"). Without
	 * amounts. One who shows no picture has their initials.
	 */
	let { supporters }: { supporters: CreditsShown['supporters'] } = $props();
</script>

<section aria-labelledby="supporters-title">
	<h2 id="supporters-title">{t('support.supporters')}</h2>
	<p>{t('support.supporters.thanks')}</p>
	{#if supporters.length}
		<ul>
			<!-- Two people can show the same name. -->
			{#each supporters as { name, picture }, i (i)}
				<li>
					<span class="face"><AvatarFace avatar="initials" {name} {picture} /></span>
					<span class="name">{name}</span>
					<PlanMarkPill mark="supporter" />
				</li>
			{/each}
		</ul>
	{:else}
		<NoneState text={t('support.supporters.none')} />
	{/if}
	<Button variant="accent" href={resolve('/support-us')}>{t('support.title')}</Button>
</section>

<style>
	section {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		padding: var(--space-4);
		border: var(--card-border);
		border-top: 0.4rem solid var(--plan-mark);
		border-radius: var(--radius-md);
		background: var(--card-background);
		text-align: center;
	}
	h2 {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.8rem;
		color: var(--plan-mark);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	/* Centred however many there are, three to a row on a narrow screen. */
	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		justify-self: stretch;
		gap: var(--space-4) var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: var(--space-2);
		width: clamp(5.5rem, 28%, 9rem);
	}
	.face {
		display: grid;
		width: min(5rem, 100% - 0.8rem);
		aspect-ratio: 1;
		border-radius: var(--radius-full);
		outline: 0.2rem solid var(--plan-mark);
		outline-offset: 0.2rem;
		margin: 0.4rem;
	}
	.name {
		max-width: 100%;
		color: var(--heading);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
</style>
