<script lang="ts" generics="Props extends { open?: boolean }">
	import type { Component } from 'svelte';

	/**
	 * A dialog or sheet whose code downloads the first time it opens, so a screen that can open
	 * it doesn't load it first. Used as the dialog itself is, with `load` beside its props:
	 * `<LazyDialog load={() => import('./ScheduleDialog.svelte')} bind:open {shownIn} />`.
	 * Once loaded it stays, so it closes with its own animation and opens at once next time.
	 */
	type LazyProps = Omit<Props, 'open'> & {
		load: () => Promise<{ default: Component<Props, object, 'open'> }>;
		open?: boolean;
	};
	let { load, open = $bindable(false), ...rest }: LazyProps = $props();

	let Loaded = $state.raw<Component<Props, object, 'open'>>();
	let loading = false;
	$effect(() => {
		if (!open || Loaded || loading) return;
		loading = true;
		load()
			.then((module) => (Loaded = module.default))
			.catch((error: unknown) => {
				// Closed, so the next tap tries again; the app's own handler reports it.
				open = false;
				throw error;
			})
			.finally(() => (loading = false));
	});
	const passed = $derived(rest as unknown as Props);
</script>

{#if Loaded}<Loaded {...passed} bind:open />{/if}
