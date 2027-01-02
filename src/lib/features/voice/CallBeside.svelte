<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { untrack, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { callFaces } from './call-faces.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { facesOf } from './faces-of.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import CallPanel from './CallPanel.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fullScreenPart } from '#lib/ui/full-screen.svelte.ts';
	import { VIDEOS } from '#lib/ui/layout/arrangement.ts';
	import { videosPlace } from '#lib/ui/layout/panel-layout.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LooseReactions from './LooseReactions.svelte';
	import ScreenStage from './ScreenStage.svelte';
	import SpotlightFace from './SpotlightFace.svelte';

	/**
	 * The board, with the call's faces in a column on its right in the Beside the board view
	 * (Trevor, 2026-12-17: "a design with videos on the right side"). Any other view, or no call
	 * on, and the board is as it always was: no box of its own. Shared by the Storyteller's board
	 * and the player's Grim tab, so both look the same (Trevor, 2026-10-28). It goes under the
	 * screen's toolbar, never round it, so the whole top bar stays for controls (Trevor,
	 * 2026-12-17: "reserve the top bar area for controls so it doesn't overlap potential videos").
	 *
	 * A few faces are one across, so the board gets the rest of the room (Trevor's pick,
	 * 2026-12-23: "Full bar and a wider board"). Under the board they are a row across it, never
	 * across the pane beside it (Trevor's pick, 2026-12-31: "Under the board only"). On a wide
	 * screen they can be moved to a panel of their own (plan M225), and the board has the room.
	 */
	interface Props {
		children: Snippet;
		/** The board's middle has room for a shared screen (ScreenMiddle), for those who choose it. */
		middle?: boolean;
	}
	let { children, middle = false }: Props = $props();

	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const shown = $derived(call?.on === true && callSettings.current.view !== 'seats');
	/** The faces in a row under the board, in place of a column beside it. */
	const below = $derived(callSettings.current.view === 'below');
	let rowHeight = $state(0);
	/** Someone's shared screen, over the board or in its middle, unless this device put it away. */
	const screen = $derived(call?.linked ? call.screen : undefined);
	const inMiddle = $derived(middle && !!gameCall?.screenInMiddle);
	/** Its full screen is open, from the middle too. */
	const filled = $derived(!!screen?.stage && fullScreenPart.current === screen.stage);
	const covered = $derived(!!screen?.shown && (!inMiddle || filled));
	/** Room for two faces across, as the mockup's laptop has it; one across on a phone. */
	const wide = new MediaQuery('min-width: 60rem', false);
	/** The most faces one across, your own included: about what a small laptop's height shows. */
	const ONE_ACROSS = 3;
	const count = $derived(call && shown ? callFaces(facesOf(call), false).length + 1 : 0);
	/**
	 * More have been in this call than fit one across. It stays so until the call or the view
	 * ends, so the board changes width once, not each time someone comes, goes or turns off.
	 */
	let many = $state(false);
	$effect.pre(() => {
		if (count === 0) many = false;
		else if (count > ONE_ACROSS) many = true;
	});
	const column = $derived(wide.current && many && !below);

	const place = videosPlace();
	/** The faces are in a panel of their own, not by the board. */
	const out = $derived(shown && !!place()?.holds(VIDEOS));
	$effect.pre(() => {
		if (!shown) return;
		const at = place();
		return untrack(() =>
			at?.offerVideos({
				label: t('room.panels.videos'),
				icon: 'camera',
				content: videos,
				onback: () => callSettings.update({ view: 'below' })
			})
		);
	});
</script>

{#snippet videos()}{#if call}<CallPanel {call} layout="panel" />{/if}{/snippet}

{#if call && screen?.shown}<ScreenStage {call} middle={inMiddle} />{/if}
<!-- The board keeps its place and what is open on it while a screen covers it. -->
<div class="under" class:covered>
	{#if screen?.who && screen.away}<span class="again" data-screenshot="skip"
			><IconButton
				outlined
				icon="shareScreen"
				label={t('voice.screen.again')}
				data-testid="shared-screen-again"
				onclick={() => screen.leave(false)}
			/></span
		>{/if}
	{#if call && shown}
		<div
			class="beside"
			class:below
			data-faces-below={(below && !out) || undefined}
			style:--under-board={below && !out ? `${rowHeight}px` : undefined}
			data-testid="call-beside"
		>
			<div class="board">
				{@render children()}
				{#if !column && !out}<SpotlightFace {call} />{/if}
				{#if !covered}<LooseReactions {call} />{/if}
			</div>
			{#if !out}<aside
					class="faces"
					data-videos
					{@attach moreGlow}
					data-screenshot="skip"
					class:roomy={wide.current}
					class:column
					bind:offsetHeight={rowHeight}
				>
					<CallPanel
						{call}
						layout={below ? 'row' : column ? 'column' : 'narrow'}
						swiped={!wide.current}
					/>
				</aside>{/if}
		</div>
	{:else}{@render children()}{#if call && !covered}<LooseReactions {call} />{/if}{/if}
</div>

<style>
	/* No box of its own: the board lies in the screen as if it weren't here. */
	.under {
		display: contents;
	}
	.under.covered {
		display: none;
	}
	/* Over the board's corner, taking no room from it. */
	.again {
		position: absolute;
		inset-block-start: var(--space-1);
		inset-inline-start: var(--space-1);
		z-index: var(--z-above);
	}
	.beside {
		display: flex;
		flex: 1;
		block-size: 100%;
		min-block-size: 0;
	}
	.board {
		position: relative;
		flex: 1;
		min-inline-size: 0;
		display: flex;
		flex-direction: column;
	}
	/* A board that sizes itself to the screen gives up the row's height (`--under-board`). */
	.below {
		flex-direction: column;
	}
	.below > .board {
		/* A table's own least height for its seats (TableGameScreen). */
		min-block-size: var(--board-least, 0);
		--spotlight-most: calc(22 * var(--u));
	}
	.faces {
		flex: none;
		inline-size: calc(6 * var(--u));
		padding: var(--space-1);
		overflow-y: auto;
		border-inline-start: var(--border);
	}
	.faces.roomy {
		inline-size: calc(11 * var(--u));
	}
	.faces.column {
		inline-size: calc(20 * var(--u));
	}
	/* In view at the foot of a board taller than a short phone's screen. */
	.below > .faces {
		position: sticky;
		inset-block-end: 0;
		z-index: var(--z-above);
		inline-size: 100%;
		padding: 0;
		overflow: hidden;
		background: var(--surface);
		border-inline-start: 0;
		border-block-start: 1px solid var(--border);
	}
</style>
