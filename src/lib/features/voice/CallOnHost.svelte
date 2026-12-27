<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { CallRoute } from './call-route.svelte.ts';
	import { setupClosed } from './setup-closed.svelte.ts';

	/**
	 * Before a device joins a call on another person's own computer (Trevor, 2026-12-25, picked as
	 * pictured): what that person can learn, and a way to hide the address. Closed without
	 * joining, this device stays out until they press their microphone or camera, as with the
	 * voice and video set-up. `CallSetup` mounts it.
	 */
	interface Props {
		route: CallRoute;
		/** Whose computer it is; none for someone who isn't in the room now. */
		name: string | undefined;
		code: string | undefined;
		/** Joining goes on to the voice and video set-up, when this device still needs it. */
		onJoin: () => void;
		open?: boolean;
	}
	let { route, name, code, onJoin, open = $bindable(false) }: Props = $props();
	/** Whoever runs the room knows who talks in private anyway. */
	const runsRoom = $derived(route.computer?.by === STORYTELLER);
	const who = $derived({ name: name ?? t('voice.servers.someone') });
	let hide = $state(false);
	$effect(() => {
		if (open) hide = route.hides;
	});

	function stayOut(): void {
		setupClosed.close(code);
		open = false;
	}
	function join(): void {
		route.agree(hide && route.canHide);
		onJoin();
	}
</script>

<Dialog
	bind:open={() => open, (now) => (now ? (open = true) : stayOut())}
	title={runsRoom ? t('voice.host.title') : t('voice.host.theirTitle', who)}
>
	<div class="ask" data-testid="call-on-host">
		<p>{runsRoom ? t('voice.host.what') : t('voice.host.theirWhat', who)}</p>
		{#if !runsRoom}<p>{t('voice.host.theirTalks')}</p>{/if}
		<Toggle
			label={t('voice.host.hide')}
			description={route.canHide ? t('voice.host.hideHint') : t('voice.host.cantHide')}
			checked={hide && route.canHide}
			disabled={!route.canHide}
			onChange={(on) => (hide = on)}
		/>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={stayOut}
			onConfirm={join}
			confirmLabel={t('voice.setup.join')}
			confirmIcon="callOpen"
		/>
	{/snippet}
</Dialog>

<style>
	.ask {
		display: grid;
		gap: var(--space-4);
	}
	p {
		margin: 0;
	}
</style>
