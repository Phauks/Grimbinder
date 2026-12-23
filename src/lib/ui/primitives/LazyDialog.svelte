<script
	lang="ts"
	generics="Props extends { open?: boolean }, Exports extends object = Record<string, never>"
>
	import { onMount, tick, type Component } from 'svelte';
	import { whenIdle } from '../when-idle.ts';

	/**
	 * A dialog or sheet whose code downloads the first time it opens, so a screen that can open
	 * it doesn't load it first. Used as the dialog itself is, with `load` beside its props:
	 * `<LazyDialog load={() => import('./ScheduleDialog.svelte')} bind:open {shownIn} />`.
	 * Once loaded it stays, so it closes with its own animation and opens at once next time.
	 * With `soon`, for one used all through a game, it downloads once the screen is up and idle,
	 * so its first opening doesn't wait either.
	 */
	type LazyProps = Omit<Props, 'open'> & {
		load: () => Promise<{ default: Component<Props, Exports, 'open'> }>;
		open?: boolean;
		soon?: boolean;
	};
	let { load, open = $bindable(false), soon = false, ...rest }: LazyProps = $props();

	let Loaded = $state.raw<Component<Props, Exports, 'open'>>();
	let dialog = $state<Exports>();
	let loading: Promise<void> | undefined;

	function fetchCode(): Promise<void> {
		loading ??= load()
			.then((module) => {
				Loaded = module.default;
			})
			.finally(() => (loading = undefined));
		return loading;
	}

	/** The dialog's own functions, for one that is opened by more than `open`. */
	export async function ready(): Promise<Exports> {
		if (!Loaded) await fetchCode();
		await tick();
		return dialog!;
	}

	onMount(() => {
		// Fetched ahead only: a failure here says nothing, and opening it tries again.
		if (soon)
			return whenIdle(() => void fetchCode().catch(() => {}), { within: 5000, fallback: 2000 });
	});

	$effect(() => {
		if (!open || Loaded) return;
		fetchCode().catch((error: unknown) => {
			// Closed, so the next tap tries again; the app's own handler reports it.
			open = false;
			throw error;
		});
	});
	const passed = $derived(rest as unknown as Props);
</script>

{#if Loaded}<Loaded bind:this={dialog} {...passed} bind:open />{/if}
