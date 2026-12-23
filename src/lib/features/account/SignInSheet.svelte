<script lang="ts">
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { Props } from './SignInSheetBody.svelte';

	/**
	 * Signing in where something on the screen needs an account (joining a public game, a review,
	 * publishing): the sign-in form in a sheet on a phone and a dialog on a computer, so the
	 * screen stays where it was. A page that needs an account as a whole shows `SignInPanel`.
	 */
	let { open = $bindable(false), ...rest }: Props = $props();
</script>

<LazyDialog load={() => import('./SignInSheetBody.svelte')} bind:open {...rest} />
