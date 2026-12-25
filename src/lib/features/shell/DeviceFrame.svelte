<script lang="ts">
	import type { Device } from './devices.ts';

	/**
	 * The real app in a frame the size of one device's screen, scaled down to fit (AppFrame's
	 * screen): the frame lays out exactly as that device would. Square corners, filling the
	 * area's whole width (the Character Lab's game, Trevor 2026-11-05: "does not go all the way
	 * across the area it lives in").
	 */
	interface Props {
		device: Pick<Device, 'width' | 'height'>;
		/** The frame's accessible title. */
		title: string;
		src: string;
		/** The frame window's name (host-storage.ts keeps a framed game out of this device's room). */
		name: string;
		/** The width of the area the frame sits in, in CSS pixels; 0 for no limit. */
		room: number;
		/**
		 * The most height the frame may take, in CSS pixels; 0 or absent for no limit. A tall
		 * screen (a phone, a tablet upright) then shrinks to fit it rather than run past it.
		 */
		roomHeight?: number;
		testid: string;
		iframe?: HTMLIFrameElement;
	}

	let {
		device,
		title,
		src,
		name,
		room,
		roomHeight,
		testid,
		iframe = $bindable()
	}: Props = $props();
</script>

<figure
	style:--w={device.width}
	style:--h={device.height}
	style:--room={room || undefined}
	style:--room-height={roomHeight || undefined}
	data-testid={testid}
>
	<div class="screen">
		<iframe {title} {name} bind:this={iframe} {src}></iframe>
	</div>
</figure>

<style>
	/* Full size, or less where the screen would be wider than the area or taller than the height
	   it may take: each less the frame's border, in CSS pixels. */
	figure {
		--fit: min(
			1,
			(var(--room, 100000) - 6) / var(--w),
			(var(--room-height, 100000) - 6) / var(--h)
		);
		margin: 0;
		display: grid;
	}
	/* The device's own CSS pixels, scaled to fit: the frame lays out exactly as that device.
	   Centred when its height holds it narrower than the area, so it looks placed. */
	.screen {
		width: calc(var(--w) * var(--fit) * 1px); /* px-ok: a device's CSS viewport */
		height: calc(var(--h) * var(--fit) * 1px); /* px-ok: a device's CSS viewport */
		justify-self: center;
		overflow: hidden;
		border: 0.15rem solid var(--border);
		background: var(--surface);
	}
	iframe {
		width: calc(var(--w) * 1px); /* px-ok: a device's CSS viewport */
		height: calc(var(--h) * 1px); /* px-ok: a device's CSS viewport */
		border: 0;
		transform: scale(var(--fit));
		transform-origin: 0 0;
	}
</style>
