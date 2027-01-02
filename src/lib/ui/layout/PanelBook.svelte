<script lang="ts" generics="V extends string">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { setOverlayLook } from '#lib/ui/primitives/overlay-look.ts';
	import RailTabs from '#lib/ui/primitives/RailTabs.svelte';
	import { VIDEOS, type PanelId, type Place } from './arrangement.ts';
	import { bookLook } from './book-look.svelte.ts';
	import './book.css';
	import type { PanelLayout } from './panel-layout.svelte.ts';

	/**
	 * One place by a game's board, away from the sidebar (plan M225), as a page in the sidebar's
	 * look: a panel under its name, or several with a tab each (Trevor, 2026-12-31). Its X puts
	 * the one in front back.
	 */
	interface Props {
		layout: PanelLayout<V>;
		place: Place<V>;
		/** What is on a panel's page. */
		content: Snippet<[PanelId<V>]>;
	}
	let { layout, place, content }: Props = $props();

	const front = $derived(layout.front(place));
	const face = $derived(layout.face(front));
	const tabs = $derived(
		place.flatMap((panel) => {
			const own = layout.face(panel);
			return own ? [{ ...own, value: panel }] : [];
		})
	);
	const look = bookLook();
	setOverlayLook(() => look.current);
</script>

{#snippet close()}
	<IconButton
		icon="close"
		label={t(front === VIDEOS ? 'room.panels.underBoard' : 'room.panels.inside')}
		onclick={() => layout.putBack(front)}
	/>
{/snippet}

<div class="panel-book">
	<div
		class="subject-pane"
		data-look="book"
		data-alone
		data-beside="side"
		{...look.current}
		data-testid="panel-book"
	>
		{#if tabs.length > 1}
			<RailTabs
				bind:value={() => front, (value) => value && layout.turn(value)}
				groups={[tabs]}
				label={t('room.panels.tabs')}
				along="top"
				panel={content}
			/>
			<div class="close">{@render close()}</div>
		{:else}
			<header class="name">
				{#if face}<Icon name={face.icon} />
					<h2>{face.label}</h2>{/if}
				{@render close()}
			</header>
			<div class="page">{@render content(front)}</div>
		{/if}
	</div>
</div>

<style>
	/* Its place beside the board, inset as each screen's own pane is (BoardPane). */
	.panel-book {
		--pane-gutter: calc(var(--menu-inset) + var(--space-2));
		box-sizing: border-box;
		height: 100%;
		margin-inline-start: calc(-1 * var(--space-3));
		padding-top: var(--pane-top, var(--menu-inset));
	}
	.subject-pane {
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	.page {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.name {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
		padding-inline: var(--pane-gutter, 0rem) var(--space-1);
		color: var(--heading);
	}
	.name > h2 {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		margin: 0;
		font-size: 1.1rem;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
