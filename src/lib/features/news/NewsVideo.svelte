<script lang="ts">
	import { onDestroy } from 'svelte';
	import { newsFilePath, type NewsContent, type NewsVideo } from '#lib/core/news/news.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { lengthText } from './news-text.ts';
	import { slowConnection } from './slow-connection.ts';

	/**
	 * A post's video: its picture with Play on it, and nothing of the video until that is pressed.
	 * A slow connection gets the small copy, and so does a video that stops to load for a while.
	 */
	interface Props {
		post: NewsContent & { video: NewsVideo };
		/** Runs to the edges of what holds it, as tall as its room allows. */
		fill?: boolean;
	}
	let { post, fill = false }: Props = $props();

	/** Stopped this long, the video changes to its small copy. */
	const STALL_MS = 4000;

	let playing = $state(false);
	let small = $state(false);
	let player = $state<HTMLVideoElement>();
	let stalled: ReturnType<typeof setTimeout> | undefined;
	/** Where to go on from in the other copy. */
	let resumeAt = 0;

	const { video } = $derived(post);
	const source = $derived(newsFilePath((small && video.small) || video.file));

	function play() {
		small = slowConnection();
		playing = true;
	}

	function moving() {
		clearTimeout(stalled);
	}

	function waiting() {
		clearTimeout(stalled);
		if (small || !video.small) return;
		stalled = setTimeout(() => {
			resumeAt = player?.currentTime ?? 0;
			small = true;
		}, STALL_MS);
	}

	function loaded() {
		if (!player || !resumeAt) return;
		player.currentTime = resumeAt;
		resumeAt = 0;
	}

	function failed() {
		moving();
		playing = false;
		toast(t('news.cantPlay'), t('news.checkConnection'));
	}

	onDestroy(moving);
</script>

<div class="frame" class:fill data-testid="news-video">
	{#if playing}
		<!-- Its captions are there when the post has them. -->
		<!-- svelte-ignore a11y_media_has_caption -->
		<video
			bind:this={player}
			src={source}
			poster={post.picture && newsFilePath(post.picture)}
			aria-label={post.title}
			controls
			autoplay
			playsinline
			onloadedmetadata={loaded}
			onwaiting={waiting}
			onplaying={moving}
			onpause={moving}
			onerror={failed}
		>
			{#if video.captions}
				<track kind="captions" src={newsFilePath(video.captions)} label={t('news.captions')} />
			{/if}
		</video>
	{:else}
		<button type="button" aria-label={t('news.play', { title: post.title })} onclick={play}>
			{#if post.picture}<img src={newsFilePath(post.picture)} alt="" />{/if}
			<span class="play"><Icon name="soundResume" /></span>
			<span class="length">{lengthText(video.seconds)}</span>
		</button>
	{/if}
</div>

<style>
	.frame {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: var(--artwork-ground);
	}
	/* The whole video in view under the page's title, black beside it on a wide window. */
	.fill {
		max-height: calc(var(--screen-height) - var(--app-top) - 8 * var(--u));
	}
	video,
	button {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
	}
	button {
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.play {
		position: absolute;
		inset-inline-start: var(--space-4);
		bottom: var(--space-4);
		display: grid;
		place-items: center;
		width: calc(4 * var(--u));
		height: calc(4 * var(--u));
		border-radius: 50%;
		background: var(--accent);
		color: var(--on-accent);
		--icon-size: calc(2 * var(--u));
	}
	.length {
		position: absolute;
		inset-inline-end: var(--space-3);
		bottom: var(--space-3);
		padding: 0.1em 0.5em;
		border-radius: var(--radius-sm);
		background: var(--artwork-ground);
		color: var(--on-artwork-ground);
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	@media (hover: hover) and (pointer: fine) {
		button:hover .play {
			filter: brightness(1.1);
		}
	}
	@media (max-width: 44rem) {
		.play {
			inset-inline-start: var(--space-3);
			bottom: var(--space-3);
			width: calc(3.5 * var(--u));
			height: calc(3.5 * var(--u));
		}
	}
</style>
