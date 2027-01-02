<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fullScreenPart } from '#lib/ui/full-screen.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import FullScreenButton from '#lib/ui/primitives/FullScreenButton.svelte';
	import { callFaces } from './call-faces.ts';
	import { facesOf } from './faces-of.ts';
	import CallFaceView from './CallFaceView.svelte';
	import ReportCameraButton from './moderation/ReportCameraButton.svelte';
	import { screenTitle, sharerOf } from './screen-name.ts';
	import LooseReactions from './LooseReactions.svelte';
	import ScreenPicture from './ScreenPicture.svelte';
	import { watchFace } from './watch-face.ts';
	import { marksOf } from '#lib/core/sync/room-voice-moderation.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * A screen someone shares in the call (Trevor, 2026-12-23: "Build functionality so ppl can
	 * share screens"), over the board with the call's faces in a line under it. Show the
	 * board puts the board back on this device alone, which is then sent no picture.
	 */
	interface Props {
		call: VoiceCall;
		/** The picture is in the middle of the board instead (ScreenMiddle). */
		middle?: boolean;
		/** What puts the shared screen away, where there is no board under it. */
		away?: string;
	}
	let { call, middle = false, away }: Props = $props();
	const screen = $derived(call.screen);
	const faces = $derived(callFaces(facesOf(call), true));
	const title = $derived(screenTitle(call));

	let stage = $state<HTMLElement>();
	const filled = $derived(!!stage && fullScreenPart.current === stage);
	/** Empty while the picture is in the middle of the board, until Full screen there fills it. */
	const open = $derived(!middle || filled);
	$effect(() => {
		const own = stage;
		screen.stage = own;
		return () => {
			screen.stage = undefined;
			// Gone from the page, it fills nothing.
			if (own && untrack(() => fullScreenPart.current) === own) fullScreenPart.current = undefined;
		};
	});
</script>

<section
	class="stage"
	class:open
	aria-label={open ? title : undefined}
	data-filled={filled || undefined}
	data-testid={open ? 'shared-screen' : undefined}
	bind:this={stage}
>
	{#if open}
		<header>
			<Icon name="shareScreen" />
			<h2>{title}</h2>
			<div class="tools">
				{#if screen.own}<Button variant="danger" onclick={() => screen.stop()}
						>{t('voice.screen.stop')}</Button
					>{:else if screen.runs}<Button variant="danger" onclick={() => screen.stopTheirs()}
						>{t('voice.screen.stop')}</Button
					>{:else if screen.who}<ReportCameraButton
						{call}
						member={screen.who}
						name={sharerOf(call)}
						screen
					/>{/if}
				<Button variant="quiet" onclick={() => screen.leave(true)}
					>{away ?? t('voice.screen.board')}</Button
				>
				{#if stage}<FullScreenButton target={stage} />{/if}
			</div>
		</header>
		<ScreenPicture {screen} />
		<!-- With voice and video off, nobody has a face to show. -->
		{#if call.on}<ul>
				{#each faces as face (face.id)}
					<li {@attach watchFace(call, face.id)}>
						<CallFaceView
							{face}
							speaking={call.speaking.includes(face.id)}
							{...marksOf(call.moderation, face.id)}
						/>
					</li>
				{/each}
			</ul>{/if}
		<LooseReactions {call} covered />
	{/if}
</section>

<style>
	.stage:not(.open) {
		display: none;
	}
	.stage.open {
		position: relative;
		display: grid;
		flex: 1;
		grid-template-rows: auto minmax(0, 1fr) auto;
		gap: var(--space-2);
		block-size: 100%;
		min-block-size: 0;
		min-inline-size: 0;
		padding: var(--space-2);
	}
	/* Over the app and under every dialog, as FullScreenStage. */
	.stage[data-filled] {
		position: fixed;
		inset: 0;
		z-index: calc(var(--z-raised) + 1);
		padding: max(var(--app-top), var(--space-2)) max(env(safe-area-inset-right), var(--space-2))
			max(env(safe-area-inset-bottom), var(--space-2))
			max(env(safe-area-inset-left), var(--space-2));
		background: var(--surface);
	}
	/* On a narrow screen the buttons go under the name, so it can always be read. */
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.tools {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	h2 {
		flex: 1 1 8rem;
		min-inline-size: 0;
		margin: 0;
		overflow: hidden;
		font-size: 1.05rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	ul {
		display: flex;
		justify-content: safe center;
		gap: var(--space-2);
		overflow-x: auto;
		margin: 0;
		padding: var(--space-1);
		list-style: none;
	}
	li {
		flex: none;
		inline-size: calc(6.5 * var(--u));
	}
</style>
