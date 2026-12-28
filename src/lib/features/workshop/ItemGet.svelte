<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopItem, WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ItemFeedback from './ItemFeedback.svelte';
	import type { KindView } from './kinds/kind-view.ts';
	import VersionSelect from './VersionSelect.svelte';

	/**
	 * Getting an item, at the top of its page's column: the version, Add to Library (or Update)
	 * and Play or its kind's own button, then Edit together and what keeps it.
	 */
	interface Props {
		/** None until it is here: the buttons keep their places, disabled. */
		page: WorkshopPage | undefined;
		/** The item, which a list may have brought before its page. */
		item: WorkshopItem | undefined;
		beta: boolean;
		/** The version in the Library, if it is there. */
		have: number | undefined;
		/** The version Download and Play get. */
		wanted: number;
		busy: boolean;
		/** The kind's own state and button, in place of Play. */
		view: KindView | undefined;
		/** Subscribe in place of Add (a collection). */
		subscribes: boolean;
		playable: boolean;
		onFollow: (beta: boolean) => void;
		onEnterCode: () => void;
		/** Adds or updates it. */
		onGet: () => void;
		onRemove: (item: WorkshopItem) => void;
		/** Puts it in the Library if it isn't there, for the kind's button; false when it couldn't. */
		ensureAdded: () => Promise<boolean>;
		onPlay: () => void;
		onTogether: () => void;
		onFavourite: () => void;
		onCollect: () => void;
	}
	let {
		page,
		item,
		beta,
		have,
		wanted,
		busy,
		view,
		subscribes,
		playable,
		onFollow,
		onEnterCode,
		onGet,
		onRemove,
		ensureAdded,
		onPlay,
		onTogether,
		onFavourite,
		onCollect
	}: Props = $props();

	const current = $derived(item !== undefined && have === wanted);
</script>

<div class="get">
	<VersionSelect {page} {beta} onChange={onFollow} {onEnterCode} />
	<div class="buttons">
		{#if current && item}
			<Button
				icon="check"
				aria-pressed="true"
				title={t('workshop.removeItem')}
				disabled={busy}
				onclick={() => onRemove(item)}
				>{t(subscribes ? 'workshop.subscribed' : 'workshop.inLibrary')}</Button
			>
		{:else}
			<Button icon="download" disabled={!page || busy || page.hidden} onclick={onGet}>
				{have === undefined || !item
					? subscribes
						? t('workshop.subscribe')
						: t('workshop.download')
					: t(have > wanted ? 'workshop.getVersion' : 'workshop.update', {
							version: versionLabel(wanted)
						})}
			</Button>
		{/if}
		{#if view}
			{@const own = view}
			<Button
				variant="accent"
				icon={own.icon}
				disabled={busy || !own.ready()}
				onclick={() => void own.act(ensureAdded)}>{own.label()}</Button
			>
		{:else}
			<Button
				variant="accent"
				icon="quickPlay"
				disabled={!page || busy || !playable || page.hidden}
				onclick={onPlay}>{t('workshop.play')}</Button
			>
		{/if}
	</div>
	{#if page?.together}
		<Button icon="edit" onclick={onTogether}>{t('together.edit')}</Button>
	{/if}
	<ItemFeedback {page} {item} {onFavourite} {onCollect} />
</div>

<style>
	.get {
		display: grid;
		gap: var(--space-2);
	}
	.buttons {
		display: grid;
		/* Side by side while both fit, else one under the other. */
		grid-template-columns: repeat(auto-fit, minmax(calc(10 * var(--u)), 1fr));
		gap: var(--space-2);
	}
</style>
