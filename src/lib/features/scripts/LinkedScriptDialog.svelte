<script lang="ts">
	import { untrack } from 'svelte';
	import type { GameData } from '#lib/core/data/index.ts';
	import type { BundleScript } from '#lib/core/workshop/bundle-file.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { linkedListing } from './linked-open.ts';
	import type { LinkedScript } from './linked-scripts.ts';
	import { fetchRemote, isRemote } from './remote-previews.svelte.ts';
	import ScriptView from './ScriptView.svelte';

	/**
	 * A script a Workshop collection links to, opened from the collection: loaded from its own site,
	 * with everything Search shows for a script.
	 */
	interface Props {
		open?: boolean;
		script: BundleScript & LinkedScript;
	}
	let { open = $bindable(false), script }: Props = $props();

	let data = $state.raw<GameData>();
	const listing = $derived(linkedListing(script));

	$effect(() => {
		if (!open || data) return;
		loadOfficialData().then(
			(loaded) => (data = loaded),
			(e) => reportError(e, { area: 'scripts' })
		);
	});
	// Why it couldn't be loaded is said over the page, so nothing moves; its Source link still works.
	$effect(() => {
		const { target } = listing;
		if (!open || !isRemote(target)) return;
		let shown = true;
		untrack(() => fetchRemote(target)).catch((e: unknown) => {
			if (shown) toast(t('scripts.linked.failed'), errorMessage(e));
		});
		return () => (shown = false);
	});
</script>

<Dialog bind:open title={script.name} titleHidden size="full">
	<div class="scroll" {@attach moreGlow} data-testid="linked-script">
		<ScriptView {listing} {data} />
	</div>
</Dialog>

<style>
	.scroll {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
</style>
