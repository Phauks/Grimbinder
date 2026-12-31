<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { ShareTarget } from './share-codes.ts';

	/**
	 * One share icon (always an icon, Trevor 2026-10-16) that opens one screen for sharing a
	 * link: QR code, link, Copy and
	 * Share (`SharePanel`). One control per link, so a Room link can sit beside the script
	 * link later without changing this one.
	 */
	interface Props {
		/** What the link is: a script, later a room. */
		what: 'script';
		/** Shown in the share sheet and under the dialog's title, e.g. the script's name. */
		title: string;
		/** The script's author and version, shown under the dialog's title when known. */
		author?: string;
		version?: string;
		/** The script's logo, for the middle of the QR code. */
		logo?: string;
		/** Makes the link; undefined disables the control (nothing to share yet). */
		target: (() => Promise<ShareTarget>) | undefined;
		/** The live room this device is in: Share hands on its link and join code instead. */
		room?: string;
		/** The share screen is open; bind it to open it from a button elsewhere. */
		open?: boolean;
		/** False leaves out the icon, for a screen opened from another button (a spectator's Share). */
		button?: boolean;
	}

	let {
		what,
		title,
		author,
		version,
		logo,
		target,
		room,
		open = $bindable(false),
		button = true
	}: Props = $props();

	/**
	 * The link is made (a share code fetched or created) as soon as the icon is pointed at,
	 * focused or pressed, and kept while the script is unchanged, so the QR code shows at
	 * once when the screen opens: the wait was the network, not drawing the QR. In a room the
	 * room's link is shared, so the script link is only made when the share screen asks for it
	 * (its offline code).
	 */
	let made: { for: () => Promise<ShareTarget>; link: Promise<ShareTarget> } | undefined;
	export function warm(): void {
		void loadDialog().catch(() => {});
		if (!room) void make();
	}
	/** The share screen's own code, downloaded with the link. */
	const loadDialog = () => import('./ShareDialog.svelte');
	// Asked for as soon as the button shows, not once idle: Share makes a code for phones with no
	// internet, so it must open when this device has just lost its own.
	onMount(() => void loadDialog().catch(() => {}));
	function make(): Promise<ShareTarget> | undefined {
		if (!target) return undefined;
		if (made?.for !== target) {
			const link = target();
			made = { for: target, link };
			// A failure is shown (and reported) by the share screen; try again next time.
			link.catch(() => {
				if (made?.link === link) made = undefined;
			});
		}
		return made.link;
	}
	const madeTarget = () => make() ?? Promise.reject(new Error('Nothing to share'));
</script>

{#if button}<div class="share">
		<IconButton
			icon="share"
			label={t(`scripts.share.button.${what}`)}
			onpointerenter={warm}
			onfocus={warm}
			onpointerdown={warm}
			onclick={() => {
				warm();
				open = true;
			}}
			disabled={!target && !room}
		/>
	</div>{/if}

<LazyDialog
	load={loadDialog}
	bind:open
	{title}
	{author}
	{version}
	{logo}
	target={target || room ? madeTarget : undefined}
	{room}
/>

<style>
	.share {
		display: flex;
		justify-content: flex-end;
	}
</style>
