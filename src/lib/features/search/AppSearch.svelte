<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { plainButtons } from '#lib/ui/primitives/named-buttons.ts';
	import SearchBox from './SearchBox.svelte';

	/**
	 * The search icon at the end of every page's bar (Trevor, 2026-12-28, picked "E: Expanding
	 * icon"): it opens over the page's own controls, which are back once it closes, and fills a
	 * phone's screen. "/" opens it from anywhere on the page.
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();
	plainButtons();

	const phone = new MediaQuery('max-width: 40rem', false);
	let term = $state('');
	let button = $state<HTMLElement>();

	function show(): void {
		term = '';
		open = true;
	}
	function close(): void {
		if (!open) return;
		// The keyboard goes back to the icon, unless something else was pressed.
		const inside = button?.parentElement?.contains(document.activeElement);
		open = false;
		if (inside) button?.querySelector('button')?.focus();
	}

	function onkeydown(event: KeyboardEvent): void {
		if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || open) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('input, textarea, select, [contenteditable], [role="dialog"]')) return;
		if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
		event.preventDefault();
		show();
	}
</script>

<svelte:window {onkeydown} />

<div class="app-search">
	<span bind:this={button} data-testid="app-search-open">
		<IconButton
			icon="search"
			label={t('search.open')}
			title={t('common.searchShortcut')}
			aria-expanded={open}
			aria-keyshortcuts="/"
			onclick={show}
		/>
	</span>
	{#if open && !phone.current}
		<div class="strip"><SearchBox bind:value={term} onclose={close} /></div>
	{/if}
</div>
<Dialog
	bind:open={() => open && phone.current, (next) => (open = next)}
	title={t('search.open')}
	size="full"
	initialFocus={() => document.querySelector<HTMLElement>('[data-testid="app-search-field"]')}
>
	<SearchBox bind:value={term} onclose={close} inline />
</Dialog>

<style>
	.app-search {
		display: grid;
		flex: none;
	}
	/* A round button beside named ones. */
	:global([data-names]) .app-search > span :global(button) {
		box-shadow: var(--button-ring);
	}
	/* Over the bar's controls, from its own edge, in its own ground. */
	.strip {
		position: absolute;
		z-index: var(--z-raised);
		inset: 0 0 auto auto;
		display: flex;
		align-items: center;
		box-sizing: border-box;
		width: min(46rem, 100% - var(--bar-start));
		height: calc(var(--tap-target) + 2 * var(--menu-inset));
		/* Its round end is where the icon's circle was. */
		padding-inline-end: var(--bar-end);
		background: var(--dialog-background, var(--surface));
	}
	.strip :global(.search-field) {
		height: var(--tap-target);
	}
</style>
