<script lang="ts">
	import { onMount } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { TWITCH_CLIENT_ID, TWITCH_OPEN, TWITCH_PANEL_ID } from '#lib/core/twitch/open.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FactList, { type Fact } from '#lib/ui/layout/FactList.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { prediction } from './prediction.ts';
	import SampleChat from './SampleChat.svelte';
	import TwitchChoices from './TwitchChoices.svelte';
	import { twitch } from './twitch-account.svelte.ts';

	/**
	 * Twitch on Extensions (plan M227): the streamer connects their account, and chooses what their
	 * chat may do. Twitch's own sign-in page comes back to this address.
	 */
	let busy = $state(false);

	onMount(() => {
		const answer = page.url.searchParams;
		if (!answer.has('code') && !answer.has('error')) return;
		busy = true;
		twitch
			.finish(answer)
			.catch(() => toast(t('twitch.failed')))
			.finally(() => (busy = false));
		// Its answer works once, and has no place in the address or the browser's history.
		replaceState(resolve('/extensions/twitch'), {});
	});

	function connect(): void {
		busy = true;
		twitch.connect().catch(() => {
			busy = false;
			toast(t('twitch.failed'));
		});
	}

	/** A running prediction can only be given back while Twitch still takes the key. */
	async function disconnect(): Promise<void> {
		await prediction.cancel().catch((error: unknown) => console.warn('twitch', error));
		await twitch.disconnect();
	}

	const sees = $derived<Fact[]>([
		{ icon: 'messages', name: t('twitch.sees.chat'), text: t('twitch.sees.chat.text') },
		{ icon: 'players', name: t('twitch.sees.players'), text: t('twitch.sees.players.text') },
		{ icon: 'lock', name: t('twitch.sees.account'), text: t('twitch.sees.account.text') },
		...(TWITCH_PANEL_ID
			? [
					{
						icon: 'siteTwitch',
						name: t('twitch.panel'),
						text: t('twitch.sees.panel.text')
					} as const
				]
			: [])
	]);
</script>

{#if TWITCH_OPEN || account.admin}
	<div class="two">
		<PageSection title={twitch.login ?? t('twitch.yours')}>
			{#snippet aside()}
				{#if twitch.login}<Button variant="quiet" onclick={() => void disconnect()}
						>{t('twitch.disconnect')}</Button
					>
				{:else}<Button
						variant="accent"
						icon="siteTwitch"
						disabled={busy || !TWITCH_CLIENT_ID}
						onclick={connect}>{t('twitch.connect')}</Button
					>{/if}
			{/snippet}
			<TwitchChoices />
		</PageSection>
		<div class="side">
			<SampleChat />
			<PageSection title={t('twitch.sees')}><FactList facts={sees} /></PageSection>
		</div>
	</div>
{:else}
	<p>{t('twitch.notOpen')}</p>
{/if}

<style>
	.two,
	.side {
		display: grid;
		align-items: start;
		align-content: start;
		gap: var(--space-5);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	/* By the pane's own width, which the list beside it takes from. */
	@container (min-width: 46rem) {
		.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: calc(4 * var(--u));
		}
	}
</style>
