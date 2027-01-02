<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import type SearchResults from './SearchResults.svelte';

	/**
	 * The box that searches the whole app, with what it finds under it (Trevor, 2026-12-28, picked
	 * "E: Expanding icon"). `AppSearch` opens it from the icon on every page's bar. A page about
	 * searching (the Workshop's Search and Discover) has it on its bar from the start instead of a
	 * box of its own: `onlist` then lists the words in the page.
	 */
	interface Props {
		value?: string;
		placeholder?: string;
		/** Enter, with the arrow keys on no result: the page lists the words itself. */
		onlist?: () => void;
		/** Closes the box itself: the icon's. */
		onclose?: () => void;
		/** The results are part of the flow, in the phone's full screen, not over the page. */
		inline?: boolean;
	}
	let { value = $bindable(''), placeholder, onlist, onclose, inline = false }: Props = $props();
	const id = $props.id();
	let root = $state<HTMLElement>();
	let field = $state<SearchField>();
	let results = $state<SearchResults>();
	let active = $state<string>();
	/** Shown while typing, on a page with a box of its own until something else is pressed. */
	let typing = $state(false);
	/** The icon's has its results ready from the start, so the first letter waits for nothing. */
	const shown = $derived(inline || !!onclose || (typing && value.trim() !== ''));

	onMount(() => {
		if (onclose) field?.focus();
	});
	// The browser's Back leaves with it open; a result closes it itself.
	afterNavigate(({ from, to }) => {
		if (from && from.url.pathname !== to?.url.pathname) done();
	});

	function done(): void {
		typing = false;
		onclose?.();
	}

	function onkey(event: KeyboardEvent): void {
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			typing = true;
			results?.move(event.key === 'ArrowDown' ? 1 : -1);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			if (shown && results?.open()) return;
			if (!onlist) return;
			typing = false;
			// Closes a phone's keyboard, so the list shows.
			if (event.target instanceof HTMLElement) event.target.blur();
			onlist();
		} else if (event.key === 'Escape' && !onclose && shown) {
			// The first Esc puts the results away; the next clears the box.
			event.preventDefault();
			event.stopPropagation();
			typing = false;
		}
	}

	function onpointerdown(event: PointerEvent): void {
		if (inline || !(event.target instanceof Node) || root?.contains(event.target)) return;
		done();
	}
</script>

<svelte:document {onpointerdown} />

<div class="search-box" class:inline bind:this={root} data-testid="app-search">
	<SearchField
		bind:this={field}
		bind:value
		label={t('search.everything')}
		placeholder={placeholder ?? t('search.everything')}
		shortcut={!onclose}
		oninput={() => (typing = true)}
		onclose={inline ? undefined : onclose}
		{onkey}
		controls={shown ? id : undefined}
		active={shown ? active : undefined}
		testid="app-search-field"
	/>
	{#if shown}
		<div class="found" {@attach moreGlow}>
			{#await import('./SearchResults.svelte') then { default: SearchResults }}
				<SearchResults
					bind:this={results}
					bind:active
					{id}
					query={value}
					first={!onlist}
					none={!onlist}
					onopen={done}
				/>
			{/await}
		</div>
	{/if}
</div>

<style>
	.search-box {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	.found {
		position: absolute;
		z-index: var(--z-overlay);
		inset: calc(100% + var(--space-2)) 0 auto auto;
		box-sizing: border-box;
		width: max(100%, 26rem);
		max-width: calc(100vw - 2 * var(--space-4));
		max-height: calc(100dvh - 6rem);
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--space-2);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		box-shadow: var(--shadow);
	}
	.inline > .found {
		position: static;
		width: auto;
		max-width: none;
		max-height: none;
		padding: var(--space-2) 0 0;
		border: 0;
		background: none;
		box-shadow: none;
	}
	/* Where the bar's controls wrap, across the page rather than under the narrow box. */
	:global([data-stacked]) .search-box:not(.inline) {
		position: static;
	}
	:global([data-stacked]) .search-box:not(.inline) > .found {
		inset: 100% var(--page-gutter) auto;
		width: auto;
		max-width: none;
	}
	/* Nothing found yet. */
	.found:not(:has(:global(.results > *))) {
		display: none;
	}
</style>
