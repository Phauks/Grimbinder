<script lang="ts">
	import { BRAND } from '#lib/core/brand.ts';
	import { alignmentLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/** A picture of a chat playing along, on Twitch's page: made-up viewers, nothing to press. */
	const GOOD = 62;
	const lines: { who: string; said: string; host?: true }[] = $derived([
		{ who: 'pixel_pat', said: '!guess Dev' },
		{ who: 'mothlamp', said: t('twitch.sample.talk') },
		{ who: 'gooseking', said: '!script' },
		{
			who: 'morgan_tells',
			said: t('twitch.said.script', { name: 'Dry County', link: `${BRAND.domain}/play` }),
			host: true
		},
		{ who: 'tea_and_dice', said: '!guess 7' }
	]);
</script>

<div class="chat" role="img" aria-label={t('twitch.sample')}>
	<span class="top"><Icon name="siteTwitch" />{t('twitch.sample.top')}</span>
	<div class="predict">
		<strong>{t('twitch.predict.title')}</strong>
		<div class="bar">
			<span>{alignmentLabel('good')} {t('twitch.page.share', { share: GOOD })}</span>
			<span class="evil"
				>{alignmentLabel('evil')} {t('twitch.page.share', { share: 100 - GOOD })}</span
			>
		</div>
		<span class="muted">{t('twitch.sample.settles')}</span>
	</div>
	{#each lines as { who, said, host } (who)}
		<p>
			<strong class:host
				>{#if host}<Icon name="stream" />{/if}{who}</strong
			>
			{said}
		</p>
	{/each}
</div>

<style>
	.chat {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		padding: var(--space-4);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface);
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--on-surface-muted);
	}
	.predict {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.bar {
		display: grid;
		grid-template-columns: 62fr 38fr;
		gap: var(--space-1);
	}
	.bar span {
		padding: 0.35em 0.7em;
		border-block-end: 0.25rem solid var(--good);
	}
	.bar .evil {
		border-color: var(--evil);
		text-align: end;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	strong {
		margin-inline-end: 0.4em;
	}
	.host {
		color: var(--heading);
	}
	.host :global(.icon) {
		margin-inline-end: 0.35em;
	}
</style>
