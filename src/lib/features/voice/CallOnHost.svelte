<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { CallRoute } from './call-route.svelte.ts';
	import { setupClosed } from './setup-closed.svelte.ts';

	/**
	 * Before a player's device joins a call on the Storyteller's own computer (Trevor, 2026-12-25,
	 * picked as pictured): what that computer sees of them, and a way to hide it. Closed without
	 * joining, this device stays out until they press their microphone or camera, as with the
	 * voice and video set-up. `CallSetup` mounts it.
	 */
	interface Props {
		route: CallRoute;
		code: string | undefined;
		/** Joining goes on to the voice and video set-up, when this device still needs it. */
		onJoin: () => void;
		open?: boolean;
	}
	let { route, code, onJoin, open = $bindable(false) }: Props = $props();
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
	title={t(route.lent ? 'voice.host.lentTitle' : 'voice.host.title')}
>
	<div class="ask" data-testid="call-on-host">
		<p>{t(route.lent ? 'voice.host.lentWhat' : 'voice.host.what')}</p>
		<Toggle
			label={t('voice.host.hide')}
			description={t(route.canHide ? 'voice.host.hideHint' : 'voice.host.cantHide')}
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
