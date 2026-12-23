<script module lang="ts">
	export interface Props {
		open?: boolean;
		/** What the account is for, in a line. */
		reason: string;
		/** Goes on with what the person was doing, once they are signed in. */
		onSignedIn?: () => void;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import { account } from './account.svelte.ts';
	import SignInPanel from './SignInPanel.svelte';

	/** What `SignInSheet` opens. */
	let { open = $bindable(false), reason, onSignedIn }: Props = $props();

	$effect(() => {
		if (!open || account.status !== 'signed-in') return;
		open = false;
		untrack(() => onSignedIn?.());
	});
</script>

<BottomSheet bind:open title={t('account.signIn.orUp')}>
	<SignInPanel bare {reason} />
</BottomSheet>
