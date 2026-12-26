<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { moving } from './moving.svelte.ts';

	/** Goes on with room `code` in our app, or from there in the browser (moving.svelte.ts). */
	let {
		code,
		join = false,
		disabled = false
	}: {
		code: string | undefined;
		/** They aren't in the room here yet, so it opens there to join. */
		join?: boolean;
		disabled?: boolean;
	} = $props();
</script>

{#if moving.offered}
	<Button
		variant="quiet"
		icon="openInNewTab"
		data-testid="switch-place"
		{disabled}
		onclick={() => code && void (join ? moving.join(code) : moving.go(code))}
	>
		{t(ownApp() ? 'room.openInBrowser' : 'room.openInApp')}
	</Button>
{/if}
