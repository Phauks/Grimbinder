<script lang="ts">
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { tick } from 'svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type PhotoScriptDialog from './PhotoScriptDialog.svelte';
	import type { Scanned } from './live-scan/LiveScan.svelte';
	import { PHOTO_ACCEPT } from './photo-accept.ts';
	import type { ScriptSource } from './saved-scripts.ts';

	/**
	 * Take a Photo and Choose a Photo (plan M54): the camera, or a photo already on the device,
	 * read on the device and reviewed. Both wherever a script is chosen, Import and /play's
	 * Choose a script included (Trevor, 2026-11-05: easier to find where a players-only game
	 * starts from a picture). Separate buttons, because a phone's photo input without `capture`
	 * opens its photo picker, not the camera (Trevor, 2026-11-06: "take a photo means take a
	 * photo", picked A, three buttons with Upload File).
	 */
	interface Props {
		/** Called with the script the photo was read as, once its review is confirmed. */
		onconfirm: (script: LoadedScript, source: ScriptSource) => void;
		/**
		 * Called with the hash of the script link in a sheet's QR code: the caller adds that
		 * exact script its own way, so there is no review.
		 */
		onlink: (hash: string) => void;
		/** Called as the photo's review opens, so a dialog the button sits in can close. */
		onopen?: () => void;
		disabled?: boolean;
		variant?: 'solid' | 'quiet';
		/**
		 * False inside a dialog that closes as the photo opens (Import): the caller shows the
		 * buttons there and calls `take()` or `choose()`, and the inputs and review stay mounted here.
		 */
		button?: boolean;
	}

	let {
		onconfirm,
		onlink,
		onopen,
		disabled = false,
		variant = 'solid',
		button = true
	}: Props = $props();

	let camera: HTMLInputElement | undefined = $state();
	let library: HTMLInputElement | undefined = $state();
	let open = $state(false);
	let dialog: PhotoScriptDialog | undefined = $state();
	let Review = $state.raw<typeof PhotoScriptDialog>();
	/** The photo's review, downloaded with its reader the first time a photo is read. */
	async function review(): Promise<PhotoScriptDialog | undefined> {
		Review ??= (await import('./PhotoScriptDialog.svelte')).default;
		await tick();
		return dialog;
	}
	let scanning = $state(false);
	/** What looked wrong with the last scan's picture, each a reason to scan again. */
	let issues = $state.raw<string[]>([]);
	/** The review is of a live scan's picture. */
	let live = $state(false);

	/**
	 * Opens the live scan (Trevor, 2026-11-18: out of its spike), which takes the picture once
	 * the sheet is held steady; the phone's own camera where the browser has no camera to give.
	 */
	export function take(): void {
		if (!navigator.mediaDevices?.getUserMedia) return camera?.click();
		onopen?.();
		scanning = true;
	}

	/** The scan's picture read: reviewed like a photo, with what looked wrong above it. */
	async function scanned(scan: Scanned): Promise<void> {
		const dialog = await review();
		if (!dialog) return;
		dialog.reset();
		issues = scan.issues;
		live = true;
		open = true;
		await dialog.addLines(scan.lines, scan.picture, scan.notes);
	}

	function rescan(): void {
		open = false;
		scanning = true;
	}

	/** Opens the device's photos (a phone's photo picker), or a file picker on a computer. */
	export function choose(): void {
		library?.click();
	}

	/** Reads a photo or PDF that arrived another way (Upload File, a dropped file). */
	export async function read(file: Blob): Promise<void> {
		onopen?.();
		const dialog = await review();
		if (!dialog) return;
		issues = [];
		live = false;
		dialog.reset();
		open = true;
		await dialog.addPhoto(file);
	}

	function onPhoto(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const file = target.files?.[0];
		target.value = '';
		if (file) void read(file);
	}
</script>

{#if button}
	<Button icon="photo" {variant} {disabled} onclick={take}>{t('scripts.picker.photo')}</Button>
	<Button icon="choosePhoto" {variant} {disabled} onclick={choose}
		>{t('scripts.picker.choosePhoto')}</Button
	>
{/if}
<input
	bind:this={camera}
	class="file"
	type="file"
	accept={PHOTO_ACCEPT}
	capture="environment"
	aria-label={t('scripts.picker.photo')}
	aria-hidden="true"
	tabindex="-1"
	data-testid="photo-input"
	onchange={onPhoto}
/>
<input
	bind:this={library}
	class="file"
	type="file"
	accept={PHOTO_ACCEPT}
	aria-label={t('scripts.picker.choosePhoto')}
	aria-hidden="true"
	tabindex="-1"
	data-testid="photo-library-input"
	onchange={onPhoto}
/>
<LazyDialog
	load={() => import('./live-scan/LiveScan.svelte')}
	bind:open={scanning}
	onscanned={(scan: Scanned) => void scanned(scan)}
	{onlink}
	onfallback={() => {
		scanning = false;
		camera?.click();
	}}
/>
{#if Review}<Review
		bind:this={dialog}
		bind:open
		{issues}
		{live}
		{onlink}
		onrescan={rescan}
		onconfirm={(script) => onconfirm(script, { kind: 'photo' })}
	/>{/if}

<style>
	.file {
		position: absolute;
		width: 1px; /* px-ok: an offscreen file input, as Import's */
		height: 1px; /* px-ok: an offscreen file input, as Import's */
		opacity: 0;
		pointer-events: none;
	}
</style>
