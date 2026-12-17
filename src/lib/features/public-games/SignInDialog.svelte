<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';

	/** Public games need an account (reports and blocks need one); codes from friends don't. */
	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Dialog bind:open title={t('public-games.signInTitle')}>
	<p>{t('public-games.signInBody')}</p>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void goto(resolve('/account'))}
			confirmLabel={t('public-games.signIn')}
			confirmIcon="account"
		/>
	{/snippet}
</Dialog>

<style>
	p {
		margin: 0;
		max-inline-size: 40ch;
		line-height: 1.45;
	}
</style>
