<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { offersApp } from '#lib/ui/app-here.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { moving } from './moving.svelte.ts';

	/** Goes on with room `code` in our app, or from there in the browser (moving.svelte.ts). */
	let {
		code,
		join = false,
		disabled = false,
		row = false
	}: {
		code: string | undefined;
		/** They aren't in the room here yet, so it opens there to join. */
		join?: boolean;
		disabled?: boolean;
		/** A row of a list, as in the Storyteller's Session, rather than a button. */
		row?: boolean;
	} = $props();

	/** On a computer, where the two are side by side; a phone's links open the app by themselves. */
	const COMPUTERS: readonly string[] = ['windows', 'macos', 'linux'];
	const app = ownApp();
	const offered = app ? COMPUTERS.includes(app.system) : offersApp();
	const label = $derived(t(app ? 'room.openInBrowser' : 'room.openInApp'));
	const go = () => code && void (join ? moving.join(code) : moving.go(code));
</script>

{#if offered && row}
	<ActionRow icon="openInNewTab" {label} data-testid="switch-place" {disabled} onclick={go} />
{:else if offered}
	<Button variant="quiet" icon="openInNewTab" data-testid="switch-place" {disabled} onclick={go}>
		{label}
	</Button>
{/if}
