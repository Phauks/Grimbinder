<script lang="ts">
	import { onMount, tick, type ComponentProps } from 'svelte';
	import { whenIdle } from '#lib/ui/when-idle.ts';
	import type ImportBox from './ImportBox.svelte';

	/**
	 * Import (`ImportBox`) with no button of its own, on a screen that opens it from its own
	 * controls (New game): the readers of every kind of file download once the screen is up and
	 * idle, or at the first press if that comes sooner, so the screen doesn't wait for them.
	 */
	type Props = Omit<ComponentProps<typeof ImportBox>, 'button' | 'face'>;
	let { busy = $bindable(false), ...rest }: Props = $props();

	let Loaded = $state.raw<typeof ImportBox>();
	let box = $state<ImportBox>();
	let loading: Promise<void> | undefined;

	async function ready(): Promise<ImportBox> {
		loading ??= import('./ImportBox.svelte')
			.then((module) => {
				Loaded = module.default;
			})
			.catch((error: unknown) => {
				// The next press tries again.
				loading = undefined;
				throw error;
			});
		await loading;
		await tick();
		return box!;
	}

	onMount(() =>
		// Fetched ahead only: a failure here says nothing, and opening it tries again.
		whenIdle(() => void ready().catch(() => {}), { within: 5000, fallback: 2000 })
	);

	export async function open(held = ''): Promise<void> {
		(await ready()).open(held);
	}
	export async function importText(typed: string): Promise<void> {
		await (await ready()).importText(typed);
	}
	/** Loaded already, these stay in the press itself: a browser opens a file picker only there. */
	export function upload(): void {
		if (box) box.upload();
		else void ready().then((loaded) => loaded.upload());
	}
	export function takePhoto(): void {
		if (box) box.takePhoto();
		else void ready().then((loaded) => loaded.takePhoto());
	}
</script>

{#if Loaded}<Loaded {...rest} bind:this={box} bind:busy button={false} />{/if}
