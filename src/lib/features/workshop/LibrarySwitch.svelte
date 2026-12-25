<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { finishRemoval, neededBy, putBack, takeOut } from './library-removal.svelte.ts';
	import ReplaceDialog from './ReplaceDialog.svelte';
	import { libraryVersion, ReplaceError } from './workshop-library.svelte.ts';
	import { workshopList } from './workshop-list.svelte.ts';
	import { addWithNeeds } from './workshop-updates.svelte.ts';

	/**
	 * What the one button that adds an item to the Library and takes it out again does (Trevor,
	 * 2026-12-25: "Just a + button", "remove to library, from same button that added"), with the
	 * questions it may ask: the + in the Workshop's lists and In your Library on an item's page.
	 * Draws no button itself; its owner calls `toggle` or `remove`.
	 */
	type Item = Pick<WorkshopItem, 'id' | 'kind' | 'name'>;

	/** The items being added now. */
	const adding = new SvelteSet<string>();
	/** What an add would replace in the Library, and which add it was. */
	let replacing = $state<string>();
	let waiting: Item | undefined;
	/** The item about to go that others in the Library need. */
	let asked = $state.raw<Item>();
	let asking = $state(false);

	export const busy = (id: string): boolean => adding.has(id);

	async function add(item: Item, replace = false) {
		if (putBack(item.id) || adding.has(item.id)) return;
		adding.add(item.id);
		try {
			await finishRemoval();
			await addWithNeeds(item, undefined, replace);
			toast(t(item.kind === 'bundle' ? 'workshop.subscribed' : 'workshop.downloaded'));
		} catch (e) {
			if (e instanceof ReplaceError) {
				waiting = item;
				replacing = e.existing;
			} else toast(t('workshop.downloadFailed'), errorMessage(e));
		} finally {
			adding.delete(item.id);
		}
	}

	/** Takes it out at once, with Undo, or asks first when something else there needs it. */
	export function remove(item: Item): void {
		if (neededBy(item.id).length) {
			asked = item;
			asking = true;
		} else takeOut(item);
	}

	export function toggle(item: Item): void {
		if (libraryVersion(item.id) === undefined) void add(item);
		else remove(item);
	}

	// Leaving the page is the end of Undo. Before the next page is drawn, not as this one is taken
	// down: a change of state then leaves the screen empty.
	beforeNavigate(({ from, to }) => {
		if (from?.url.pathname !== to?.url.pathname) void finishRemoval();
	});
	onMount(() => {
		// The list says what needs what.
		void workshopList.load();
		const finish = () => void finishRemoval();
		addEventListener('pagehide', finish);
		return () => removeEventListener('pagehide', finish);
	});
</script>

<ReplaceDialog bind:name={replacing} onConfirm={() => waiting && void add(waiting, true)} />
<ConfirmDialog
	bind:open={asking}
	title={t('workshop.removeTitle', { name: asked?.name ?? '' })}
	description={t('workshop.removeNeeded', { names: intl.list(asked ? neededBy(asked.id) : []) })}
	danger
	onConfirm={() => asked && takeOut(asked)}
/>
