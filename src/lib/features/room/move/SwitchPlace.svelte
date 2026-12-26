<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { moving } from './moving.svelte.ts';

	/** Goes on with room `code` in our app, or from there in the browser (moving.svelte.ts). */
	let { code }: { code: string } = $props();
</script>

{#if moving.offered}
	<Button
		variant="quiet"
		icon="openInNewTab"
		data-testid="switch-place"
		onclick={() => void moving.go(code)}
	>
		{t(ownApp() ? 'room.openInBrowser' : 'room.openInApp')}
	</Button>
{/if}
