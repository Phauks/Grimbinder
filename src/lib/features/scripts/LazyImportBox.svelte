<script lang="ts">
	import { onMount, tick, type ComponentProps } from 'svelte';
	import { whenIdle } from '#lib/ui/when-idle.ts';
	import type ImportBox from './ImportBox.svelte';

	/**
	 * Import (ImportBox.svelte) on a screen that opens without it, such as New game: it reads
	 * every kind of file, so its code downloads once the screen is up and idle, or when it is first
	 * asked for. Drawn by the page's own buttons, so it has no button and takes no drops.
	 */
	type Props = Omit<ComponentProps<typeof ImportBox>, 'button' | 'face'>;
	let { busy = $bindable(false), ...rest }: Props = $props();

	let Loaded = $state.raw<typeof ImportBox>();
	let box = $state<ReturnType<typeof ImportBox>>();
	let loading: Promise<void> | undefined;

	async function ready(): Promise<ReturnType<typeof ImportBox>> {
		loading ??= import('./ImportBox.svelte')
			.then((module) => {
				Loaded = module.default;
			})
			.finally(() => (loading = undefined));
		if (!Loaded) await loading;
		await tick();
		return box!;
	}

	// Fetched ahead only: a failure here says nothing, and asking for it tries again.
	onMount(() => whenIdle(() => void ready().catch(() => {}), { within: 5000, fallback: 2000 }));

	export async function open(held = ''): Promise<void> {
		(await ready()).open(held);
	}
	export async function importText(typed: string): Promise<void> {
		await (await ready()).importText(typed);
	}
	/** At once when it's here: a browser opens its file chooser only right after a press. */
	export function upload(): void {
		if (box) box.upload();
		else void ready().then((loaded) => loaded.upload());
	}
	export function takePhoto(): void {
		if (box) box.takePhoto();
		else void ready().then((loaded) => loaded.takePhoto());
	}
</script>

{#if Loaded}<Loaded bind:this={box} bind:busy button={false} {...rest} />{/if}
