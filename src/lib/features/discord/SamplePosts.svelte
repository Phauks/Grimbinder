<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { nextSaturday } from './next-saturday.ts';

	/** A picture of what the bot posts, on the Discord bot page: two made-up games, nothing to press. */
	const when = $derived(
		intl.date(nextSaturday(Date.now()), {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		})
	);
	const ago = $derived(intl.relative(-12, 'minute'));
	const game = 'Dry County';
</script>

{#snippet post(
	kind: 'scheduled' | 'open',
	title: string,
	state: string,
	facts: [string, string][],
	button: string
)}
	<div class={['post', kind]}>
		<strong>{title}</strong>
		<span class="muted">{state}</span>
		<div class="facts">
			{#each facts as [name, value] (name)}
				<div><span class="muted name">{name}</span><span>{value}</span></div>
			{/each}
		</div>
		<span class="press">{button}</span>
	</div>
{/snippet}

<div class="sample" role="img" aria-label={t('discord.sample')}>
	<span class="muted channel"><Icon name="siteDiscord" />{t('discord.sample.channel')}</span>
	{@render post(
		'scheduled',
		t('discord.sample.scheduled'),
		t('discord.sample.for', { when }),
		[
			[t('discord.sample.host'), 'sam.k'],
			[t('discord.sample.going'), t('discord.sample.goingCount', { count: 5, seats: 10 })],
			[t('discord.sample.game'), game]
		],
		t('discord.sample.see')
	)}
	{@render post(
		'open',
		game,
		t('discord.sample.open'),
		[
			[t('discord.sample.host'), 'riley_tells'],
			[t('discord.sample.opened'), ago]
		],
		t('discord.sample.join')
	)}
</div>

<style>
	.sample,
	.post {
		display: grid;
		gap: var(--space-3);
	}
	.post {
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
		border-inline-start: calc(0.25 * var(--u)) solid var(--heading);
		border-radius: var(--radius-md);
		background: var(--surface);
	}
	.open {
		border-color: var(--good);
	}
	.channel {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) calc(2 * var(--u));
	}
	.facts > div {
		display: grid;
	}
	.name {
		font-size: 0.85rem;
	}
	.press {
		justify-self: start;
		padding: var(--space-1) var(--space-3);
		border: var(--control-border);
		border-radius: var(--radius-sm);
		font-weight: 600;
	}
</style>
