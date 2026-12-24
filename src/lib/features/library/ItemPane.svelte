<script lang="ts" module>
	import { getContext, setContext } from 'svelte';

	const WINDOW = Symbol('library-window');
	/** How the Library opens the previewed item in a window over the page. */
	export function setLibraryWindow(open: () => void) {
		setContext(WINDOW, open);
	}

	const PICK = Symbol('library-pick');
	type LibraryPick = { active: () => boolean; label: () => string; pick: () => void };
	/** How a Library picker takes the previewed item (its button replaces the item's own). */
	export function setLibraryPick(pick: LibraryPick) {
		setContext(PICK, pick);
	}
</script>

<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { Snippet } from 'svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import { rowMenu, type ItemActions } from './item-actions.ts';

	/**
	 * The open item, to the right of the list (Trevor, 2026-10-18: "open it to the right side,
	 * not as a modal, so that you can easily go between different items"). Where three columns
	 * don't fit, it fills the screen instead and its ✕ goes back to the list. Its name, then one
	 * main button, Edit and ⋯ with the rest in words (Trevor, 2026-12-23: option A).
	 */
	interface Props {
		open?: boolean;
		title: string;
		/** Beside the list; otherwise over the whole screen. */
		inline: boolean;
		/** Replaces the title's text, e.g. with a character badge (names show as badges). */
		heading?: Snippet;
		actions?: ItemActions;
		/** None for the pane with nothing open. */
		children?: Snippet;
	}

	let { open = $bindable(false), title, inline, heading, actions, children }: Props = $props();
	const openWindow = getContext<(() => void) | undefined>(WINDOW);
	const pick = getContext<LibraryPick | undefined>(PICK);
	const report = rowMenu();
	$effect.pre(() => {
		if (report && actions) report(actions);
	});
	/** In a picker the item is only there to be chosen. */
	const shown = $derived.by((): ItemActions | undefined =>
		pick?.active()
			? {
					main: { value: 'pick', label: pick.label(), icon: 'open', onSelect: pick.pick },
					more: []
				}
			: actions
	);
</script>

{#if report}
	<!-- Only its actions are asked for, for its row's ⋯. -->
{:else if inline}
	<!-- Always there, so the list never moves when an item opens. -->
	<section
		class="pane"
		class:open
		aria-label={open ? title : t('library.pane')}
		data-testid="library-pane"
	>
		{#if open}
			<header class="head">
				<h2>
					{#if heading}{@render heading()}{:else}{title}{/if}
				</h2>
				<div class="head-actions">
					{#if openWindow && !pick?.active()}
						<IconButton icon="openItem" label={t('library.openWindow')} onclick={openWindow} />
					{/if}
					<IconButton icon="close" label={t('common.close')} onclick={() => (open = false)} />
				</div>
			</header>
			{@render acts()}
			<div class="body" {@attach moreGlow} data-own-scroll>{@render children?.()}</div>
		{:else}
			<div class="none"><NoneState icon="library" text={t('none.open')} fill /></div>
		{/if}
	</section>
{:else}
	<Dialog bind:open {title} size="full" {heading}>
		{@render acts()}
		<!-- A full dialog doesn't scroll itself: its content does (Trevor, 2026-10-18). -->
		<div class="body screen" {@attach moreGlow} data-testid="library-pane">
			{@render children?.()}
		</div>
	</Dialog>
{/if}

{#snippet button(entry: MenuEntry, variant: 'accent' | 'solid')}
	<Button {variant} icon={entry.icon} disabled={entry.disabled} onclick={() => entry.onSelect()}
		>{entry.label}</Button
	>
{/snippet}

{#snippet acts()}
	{#if shown}
		<div class="acts" data-testid="library-item-actions">
			{#if shown.main}{@render button(shown.main, 'accent')}{/if}
			{#if shown.edit}{@render button(shown.edit, 'solid')}{/if}
			{#if shown.more.length}
				<span class="more"
					><Menu label={t('library.moreFor', { name: title })} items={shown.more} /></span
				>
			{/if}
		</div>
	{/if}
{/snippet}

<style>
	.pane {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto auto minmax(0, 1fr);
		min-width: 0;
		min-height: 0;
	}
	/* Part of the Library's one window: the open item's header carries the accent, as its row does. */
	.pane.open .head {
		box-shadow: inset 0 0.25rem 0 var(--accent);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-2) 0 var(--space-3);
	}
	/* What the item can do, under its name and over what scrolls. */
	.acts {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding-block: var(--space-2) var(--space-3);
		border-bottom: var(--card-border);
	}
	.pane .acts {
		padding-inline: var(--space-3) var(--space-2);
	}
	.more {
		margin-inline-start: auto;
	}
	h2 {
		flex: 1 1 auto;
		min-width: 0;
		max-width: 100%;
		margin: 0;
		font-size: var(--section-title-size);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.head-actions {
		display: flex;
		margin-inline-start: auto;
		align-items: center;
		gap: var(--space-1);
	}
	.pane .body {
		--pinned-inset: var(--space-3);
		min-height: 0;
		grid-row: -2 / -1;
		overflow-y: auto;
		padding: var(--space-3);
	}
	.screen {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		margin-top: var(--space-3);
	}
	.none {
		grid-row: 1 / -1;
		display: flex;
		flex-direction: column;
	}
</style>
