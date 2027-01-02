<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { Popover } from '@ark-ui/svelte/popover';
	import { Portal } from '@ark-ui/svelte/portal';
	import { useOverlayLook } from './overlay-look.ts';
	import { usePortalTarget } from './portal-target.ts';
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	interface Props {
		open?: boolean;
		title: string;
		/**
		 * The element the popover points at. Many small triggers can share one popover this
		 * way (a page of rules terms would otherwise mount hundreds); each trigger sets the
		 * anchor and opens it. Focus returns to the anchor on close.
		 */
		anchor?: HTMLElement;
		/** The button that opens it, where the anchor is a box around it: focus returns here. */
		opener?: HTMLElement;
		/** Taps on these elements do not dismiss it (another trigger that will switch it). */
		keepOpenOn?: (target: Element) => boolean;
		/** Where it opens beside its anchor; it still turns or shifts to stay on the screen. */
		placement?: 'bottom' | 'bottom-end';
		/** Room for a few controls side by side (the day timer's), not only a line of text. */
		wide?: boolean;
		/** Replaces the title's text, as a sheet's: a title that links, or is read out in full. */
		heading?: Snippet;
		/** Extra icon buttons in the header, just before Close, as Dialog's. */
		headActions?: Snippet;
		/** A Back button before the title, for a popover with a list and a page for each row. */
		onback?: () => void;
		children: Snippet;
	}

	let {
		open = $bindable(false),
		title,
		anchor,
		opener,
		keepOpenOn,
		placement = 'bottom',
		wide = false,
		heading,
		headActions,
		onback,
		children
	}: Props = $props();
	/** Inside a full-screen view (the grim cover), into it; else the body (portal-target.ts). */
	const portalTarget = usePortalTarget();
	const overlayLook = useOverlayLook();

	/**
	 * An overlay under this one closed (a step dialog with a glossary word open in it). Zag
	 * would close this one from inside that close, with a flushSync that crashes Svelte 5.57
	 * (null batch), so close it ourselves just after, through `open`.
	 */
	function dismissedByParent(event: { preventDefault(): void }) {
		event.preventDefault();
		queueMicrotask(() => (open = false));
	}
</script>

<!--
	A small overlay anchored to an element: extra detail without moving the page.
	Tap outside, Escape or the close button dismisses it.
-->
<Popover.Root
	bind:open
	lazyMount
	unmountOnExit
	positioning={{
		placement,
		gutter: 6,
		overflowPadding: 12,
		flip: true,
		getAnchorElement: () => anchor ?? null
	}}
	finalFocusEl={() => opener ?? anchor ?? null}
	onRequestDismiss={dismissedByParent}
	onInteractOutside={(event) => {
		const target = event.detail.originalEvent.target;
		if (target instanceof Element && (anchor?.contains(target) || keepOpenOn?.(target))) {
			event.preventDefault();
		}
	}}
>
	<Portal container={portalTarget()}>
		<Popover.Positioner>
			<Popover.Content
				{...overlayLook()}
				{@attach moreGlow}
				aria-label={title}
				data-wide={wide ? '' : undefined}
			>
				<div class="head">
					{#if onback}
						<!-- Takes the focus the tapped row had, so it isn't lost with the list. -->
						<button
							type="button"
							class="back"
							aria-label={t('common.back')}
							onclick={onback}
							{@attach (button) => button.focus()}><Icon name="back" /></button
						>
					{/if}
					<Popover.Title
						>{#if heading}{@render heading()}{:else}{title}{/if}</Popover.Title
					>
					{#if headActions}<span class="head-actions">{@render headActions()}</span>{/if}
					<Popover.CloseTrigger aria-label="Close"><Icon name="close" /></Popover.CloseTrigger>
				</div>
				{@render children()}
			</Popover.Content>
		</Popover.Positioner>
	</Portal>
</Popover.Root>

<style>
	:global([data-scope='popover'][data-part='content']) {
		position: relative;
		z-index: var(--z-popover);
		width: min(20rem, calc(100vw - 2 * var(--space-4)));
		/* Never taller than the room beside its anchor (Ark sets --available-height). */
		max-height: var(--available-height, none);
		overflow-y: auto;
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--dialog-background);
		color: var(--dialog-color);
		box-shadow: var(--shadow);
		font-size: 0.95rem;
		line-height: calc(1.4 * var(--line-spacing));
		text-align: start;
		text-transform: none;
		letter-spacing: normal;
	}
	:global([data-scope='popover'][data-part='content'][data-wide]) {
		width: min(25rem, calc(100vw - 2 * var(--space-4)));
		padding: var(--space-2) var(--space-4) var(--space-4);
	}
	:global([data-scope='popover'][data-part='content'][data-state='open']) {
		/* A layer of its own after the fade too, as Dialog's parts have. */
		will-change: opacity;
		animation: popover-in var(--duration-fast) var(--ease-out);
	}
	:global([data-scope='popover'][data-part='title']) {
		margin: 0;
		font-family: var(--font-heading);
		font-weight: var(--font-heading-weight);
		font-size: 1.1rem;
		color: var(--heading);
	}
	:global([data-scope='popover'][data-part='close-trigger']) {
		display: grid;
		place-items: center;
		flex: none;
		padding: 0;
		margin-right: calc(var(--space-2) * -1);
		border: 0;
		/* Not `background: none`: that would reset the shared hover tint (base.css). */
		background-color: transparent;
		color: inherit;
		cursor: pointer;
		--icon-size: 1.25rem;
	}
	.back {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--tap-target);
		margin-inline: calc(var(--space-2) * -1);
		padding: 0;
		border: 0;
		background-color: transparent;
		color: inherit;
		cursor: pointer;
		--icon-size: 1.25rem;
	}
	/* The title follows Back; Close keeps the far end. */
	.back + :global([data-part='title']) {
		margin-inline-end: auto;
	}
	.head-actions {
		display: flex;
		margin-left: auto;
	}
	/* Close sits as close to the last icon as the icons sit to each other (Trevor, 2026-10-23:
	   uneven gaps); the head's gap stays between the title and the icons. */
	.head-actions + :global([data-part='close-trigger']) {
		margin-left: calc(var(--space-2) * -1);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	@keyframes -global-popover-in {
		from {
			opacity: 0;
		}
	}
</style>
