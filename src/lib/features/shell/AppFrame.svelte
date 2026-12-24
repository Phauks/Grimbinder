<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { LAB_FRAME_NAME, SAMPLE_FRAME_NAME } from '#lib/features/room/host-storage.ts';
	import DeviceFrame from '#lib/features/test-room/DeviceFrame.svelte';
	import type { Device } from '#lib/features/test-room/devices.ts';
	import { onLabFrameReady, openInLabFrame, pagePath, type FrameTarget } from './app-frame.ts';

	/**
	 * The app in a frame on one of its own pages, kept for every target: the Character
	 * Analyzer's game (plan M37) and the Features page's demo (plan M95). Each new target opens
	 * inside the app already running in it, about four times faster than loading the app again
	 * (load timing, 2026-11-06). Until that app says it is listening (it is still starting), the
	 * frame loads the target's address afresh, and opens the target again once it listens, so a
	 * pane view is turned to as well.
	 */
	interface Props {
		/** What it shows; nothing yet loads Home. A new object opens it again, even the same. */
		target: FrameTarget | undefined;
		device: Pick<Device, 'width' | 'height'>;
		/** The width it may fill. */
		room: number;
		/** The most height it may take; none without it. */
		roomHeight?: number;
		/** Brings the frame into view each time it is sent somewhere new. */
		reveal?: boolean;
		title: string;
		testid: string;
		/** With a made-up account, its friends and a call, in place of this device's own. */
		samples?: boolean;
		/** The frame itself, for what the page draws over it. */
		frame?: HTMLIFrameElement;
	}

	let {
		target,
		device,
		room,
		roomHeight,
		reveal = false,
		title,
		testid,
		samples = false,
		frame = $bindable()
	}: Props = $props();

	const pathOf = (to: FrameTarget | undefined): string =>
		!to
			? resolve('/')
			: 'page' in to
				? pagePath(to.page)
				: resolve('/game/[gameId]', { gameId: to.gameId });

	let src = $state(untrack(() => pathOf(target)));
	let listening = false;

	function send(to: FrameTarget | undefined): void {
		if (!to) return;
		const inFrame = frame?.contentWindow;
		if (listening && inFrame) openInLabFrame(inFrame, $state.snapshot(to) as FrameTarget);
		else {
			listening = false;
			src = pathOf(to);
		}
	}

	$effect(() =>
		onLabFrameReady(
			() => frame?.contentWindow,
			() => {
				listening = true;
				send(untrack(() => target));
			}
		)
	);
	$effect(() => {
		const to = target;
		untrack(() => send(to));
		// Whole in view: after a dialog that sent it here has closed and handed focus back, so
		// that doesn't scroll it away again.
		if (to && untrack(() => reveal))
			requestAnimationFrame(() => frame?.parentElement?.scrollIntoView({ block: 'start' }));
	});
</script>

<!-- Its window name keeps its game out of this device's room (host-storage.ts). No caption
     over it (Trevor, 2026-11-05: "remove text"). -->
<DeviceFrame
	bind:iframe={frame}
	{device}
	{title}
	name={samples ? SAMPLE_FRAME_NAME : LAB_FRAME_NAME}
	{src}
	zoom={1}
	{room}
	{roomHeight}
	square
	{testid}
/>
