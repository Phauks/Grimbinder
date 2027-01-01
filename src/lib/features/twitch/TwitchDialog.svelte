<script lang="ts">
	import { TWITCH_CLIENT_ID } from '#lib/core/twitch/open.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import TwitchChoices from './TwitchChoices.svelte';
	import { twitch } from './twitch-account.svelte.ts';

	/** What chat may do, over Your stream. Twitch's sign-in opens in a tab of its own: the game stays. */
	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Dialog bind:open title={t('extensions.twitch')}>
	<TwitchChoices inGame />
	{#snippet actions()}
		<Button
			variant="quiet"
			icon="siteTwitch"
			disabled={!!twitch.login || !TWITCH_CLIENT_ID}
			onclick={() => void twitch.connect(true).catch(() => toast(t('twitch.failed')))}
			>{t('twitch.connect')}</Button
		>
		<Button variant="solid" onclick={() => (open = false)}>{t('voice.record.done')}</Button>
	{/snippet}
</Dialog>
