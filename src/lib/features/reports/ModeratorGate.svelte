<script lang="ts">
	import type { Snippet } from 'svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import AdminsOnly from '#lib/features/account/AdminsOnly.svelte';

	/**
	 * What a moderator, or an admin chosen in the app, does before their first report: the second
	 * step on this device, then the rules. For everyone else, the page itself. The server gives no
	 * report before (worker/admins.ts).
	 */
	let { children }: { children: Snippet } = $props();
</script>

{#if account.moderator === 'step' || account.mustAgree}
	<AdminsOnly text="" />
{:else}
	{@render children()}
{/if}
