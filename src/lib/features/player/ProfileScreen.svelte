<script lang="ts">
	import Page from '#lib/ui/layout/Page.svelte';
	import ProfileView from './ProfileView.svelte';

	/**
	 * The Profile page (Trevor, 2026-12-18, A: Profile and Account on one page): the player's
	 * look and words first, since they change often, and the account behind one button under
	 * the seat.
	 */
	let accountOpen = $state(false);
</script>

<Page>
	<ProfileView surface="page" bind:accountOpen />
</Page>
