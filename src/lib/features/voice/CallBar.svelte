<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

	/**
	 * Where this device still is while other pages are open: a group's voice channel (ChannelBar)
	 * or the Room (RoomBar), its name leading back, and its buttons (Trevor picked it as mocked,
	 * 2026-12-27). At the foot of the menu on a wide screen, and of the page elsewhere (`foot`).
	 */
	interface Props {
		/** Where its name leads, resolved. */
		href: string;
		/** What the bar is, read out. */
		label: string;
		icon: IconSlot;
		name: string;
		/** One line under the name. */
		line: string;
		/** This device is in the call. */
		live: boolean;
		foot?: boolean;
		/** In the menu too, its buttons are beside the name: there are only one or two. */
		oneRow?: boolean;
		testid: string;
		/** Beside the name, in the menu. */
		aside?: Snippet;
		buttons: Snippet;
	}
	let {
		href,
		label,
		icon,
		name,
		line,
		live,
		foot = false,
		oneRow = foot,
		testid,
		aside,
		buttons
	}: Props = $props();
</script>

<!-- `data-holds-update`: a new version of the app waits, as loading it would end the call. -->
<section
	class:foot
	class:one-row={oneRow}
	class:pinned-bottom={foot}
	aria-label={label}
	data-holds-update
	data-testid={testid}
>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by who gives it -->
	<a {href}>
		<span class="mark" data-in={live || undefined}><Icon name={icon} /></span>
		<span class="words">
			<span class="name">{name}</span>
			<span class="line">{line}</span>
		</span>
		{@render aside?.()}
	</a>
	<div class="buttons">{@render buttons()}</div>
</section>

<style>
	section {
		flex: none;
		display: grid;
		gap: var(--space-2);
		margin-block-start: var(--space-2);
		margin-inline: calc(-1 * var(--menu-inset));
		padding: var(--space-2) calc(var(--menu-inset) + var(--space-1));
		border-block-start: 1px solid var(--border);
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-inline-size: 0;
		min-block-size: var(--tap-target);
		color: inherit;
		text-decoration: none;
	}
	a:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.mark {
		display: grid;
		flex: none;
		color: var(--on-surface-muted);
		font-size: 1.3rem;
	}
	.mark[data-in] {
		color: var(--call-speaking);
	}
	.words {
		display: grid;
		flex: 1;
		min-inline-size: 0;
		line-height: calc(1.25 * var(--line-spacing));
	}
	.name,
	.line {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		font-weight: 600;
	}
	.line {
		color: var(--on-surface-muted);
		font-size: 0.8rem;
	}
	.buttons {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1);
	}
	/* Every button apart from the next by as much, the two that come together too. */
	section:not(.one-row) .buttons :global(.controls) {
		display: contents;
	}
	/* As tall as `.pinned-bottom` keeps room for (base.css). */
	.foot {
		position: fixed;
		inset: auto 0 0;
		z-index: var(--z-raised);
		margin: 0;
		padding: var(--space-2) max(env(safe-area-inset-right), var(--space-3))
			calc(var(--space-2) + env(safe-area-inset-bottom))
			max(env(safe-area-inset-left), var(--space-3));
		background: var(--surface-raised);
	}
	.one-row {
		display: flex;
		align-items: center;
	}
	.one-row > a {
		flex: 1;
	}
</style>
