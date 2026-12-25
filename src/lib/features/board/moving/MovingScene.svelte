<script lang="ts">
	// Runs the clock for the scene showing, paces its frames and keeps the frame rate up by
	// trading the smoky layer's sharpness (never the sparks'). fps 'screen' draws once per
	// screen refresh; '30' caps it. Held still or paused, it draws only when a setting changes.
	import { useTask, useThrelte } from '@threlte/core';
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import type { MovingChoice, MovingMotion } from '#lib/core/backgrounds/moving.ts';
	import { provideClock } from './gl/clock.ts';
	import SceneShot from './SceneShot.svelte';
	import Vortex from './scenes/Vortex.svelte';
	import Fire from './scenes/Fire.svelte';
	import Rain from './scenes/Rain.svelte';
	import Layers from './scenes/Layers.svelte';
	import Stars from './scenes/Stars.svelte';
	import YinYang from './scenes/YinYang.svelte';

	interface Props {
		/** One of the app's own scenes with its settings, or someone's own layers. */
		choice?: MovingChoice;
		layers?: readonly Layer[];
		fps: MovingMotion['fps'];
		still: boolean;
		paused: boolean;
		onshot?: (url: string) => void;
	}
	let { choice, layers, fps, still, paused, onshot }: Props = $props();
	const SCENES = { vortex: Vortex, fire: Fire, rain: Rain, stars: Stars, yinyang: YinYang };
	const Scene = $derived(choice && SCENES[choice.id]);

	const hasShader = $derived(layers?.some(({ kind }) => kind === 'shader') ?? false);

	const clock = provideClock();
	$effect.pre(() => void (clock.still = still || paused));
	const { invalidate } = useThrelte();
	const LOOP = 3600;
	const SCALES = [1, 0.85, 0.7, 0.55, 0.45, 0.35];
	/** Frames a second under which a device can't use the app while a shader draws. */
	const TOO_SLOW = 8;
	const RATES = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240];

	// Screen refresh, read from the shortest gaps between animation frames: the browser only
	// hands out frames on refresh, so even a slow frame lands on a multiple of it. It is read
	// again every 60 frames and only changes when two readings in a row agree.
	const gaps: number[] = [];
	let lastNow = 0;
	let refresh = 60;
	let candidate = 60;
	let sinceRead = 0;
	function readRefresh(now: number) {
		if (lastNow) {
			gaps.push(now - lastNow);
			if (gaps.length > 240) gaps.shift();
		}
		lastNow = now;
		if (gaps.length < 60 || ++sinceRead < 60) return;
		sinceRead = 0;
		const sorted = [...gaps].sort((a, b) => a - b);
		const hz = 1000 / sorted[Math.floor(sorted.length * 0.25)];
		const snapped = RATES.reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a));
		if (snapped === candidate) refresh = snapped;
		candidate = snapped;
	}

	let drawn = 0;
	let windowStart = 0;
	let level = 0;
	let goodWindows = 0;
	let accum = 0;
	let patience = 4;
	let raisedAt = 0;
	let slowWindows = 0;
	// Not auto-invalidating: the task draws only when it calls invalidate() itself, so a
	// held-still or paused background draws no frames at all.
	useTask(
		(delta) => {
			if (still || paused) {
				lastNow = 0;
				windowStart = 0;
				return;
			}
			const now = performance.now();
			readRefresh(now);
			const target = fps === 'screen' ? refresh : Math.min(Number(fps), refresh);
			const period = 1 / target;
			accum += delta;
			// A small slack keeps a 30 cap at 30 on a 60 Hz screen.
			if (fps !== 'screen' && accum < period * 0.92) return;
			// What is left over waits for the next frame, so it is not also counted in this one:
			// counting it twice made capped frames uneven.
			const left = fps === 'screen' ? 0 : Math.max(0, Math.min(accum - period, period));
			const step = Math.min(accum - left, 0.1);
			accum = left;
			clock.t = (clock.t + step) % LOOP;
			drawn++;
			invalidate();
			// Once a second, judge whether the target was met, and adjust the smoky layer.
			if (!windowStart) windowStart = now;
			if (now - windowStart < 1000) return;
			const measured = (drawn * 1000) / (now - windowStart);
			// Each change resizes the smoky buffer, a hitch of its own, so a sharper buffer that
			// then misses frames waits twice as long before it is tried again (up to a minute).
			if (hasShader && measured < TOO_SLOW) {
				// Straight to the least sharp, then three seconds more before the shader stops.
				level = SCALES.length - 1;
				if (++slowWindows > 3) clock.tooSlow = true;
			} else slowWindows = 0;
			if (measured < target * 0.9 && level < SCALES.length - 1) {
				if (raisedAt && now - raisedAt < 3000) patience = Math.min(patience * 2, 60);
				level++;
				goodWindows = 0;
				raisedAt = 0;
			} else if (measured >= target * 0.97) {
				if (++goodWindows >= patience && level > 0) {
					level--;
					goodWindows = 0;
					raisedAt = now;
				}
			} else goodWindows = 0;
			clock.bgScale = SCALES[level];
			drawn = 0;
			windowStart = now;
		},
		{ autoInvalidate: false }
	);
	$effect(() => {
		JSON.stringify(choice?.params ?? layers);
		void still;
		void paused;
		invalidate();
	});
</script>

{#if onshot}<SceneShot {onshot} />{/if}
{#if layers}
	<Layers {layers} />
{:else if choice}
	{#key choice.id}
		<Scene params={choice.params} />
	{/key}
{/if}
