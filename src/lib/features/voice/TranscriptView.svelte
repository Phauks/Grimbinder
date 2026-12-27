<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import {
		searchLines,
		transcriptParts,
		type HeardLine,
		type TranscriptPart
	} from '#lib/core/transcribe/transcript.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { callSettings } from './call-settings.svelte.ts';
	import CaptionSettings from './captions/CaptionSettings.svelte';
	import CaptionsDownload from './captions/CaptionsDownload.svelte';
	import { captionsModel } from './captions/captions-model.svelte.ts';
	import TalkingDots from './captions/TalkingDots.svelte';
	import { chatTime } from './chat/conversations.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import { heardLines } from './heard-lines.svelte.ts';

	/**
	 * What was said in the call, by whom and when, in every game's pane after Chat (Trevor,
	 * 2026-12-23, "A: its own Transcript tab"): the captioned lines this device heard while its
	 * switch was on (heard-lines.svelte.ts), by night and day, the newest at the foot. The switch
	 * is in Caption settings, apart from Show captions, so the list needs no strip over the board.
	 * Nothing here copies or saves a line.
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const can = $derived(!!gameCall?.captionable);
	let search = $state('');

	/** By the name they have now; people who left have the one they spoke under. */
	const nameOf = (line: HeardLine) => call?.names[line.speaker] ?? line.name;
	const lines = $derived(call ? heardLines.lines : []);
	const parts = $derived(transcriptParts(searchLines(lines, search, nameOf)));
	/** Whose next line is on its way, where this list will get it. */
	const talking = $derived(
		callSettings.current.transcript && !call?.waitingRoom && !search
			? (call?.captions.talking ?? [])
			: []
	);
	const none = $derived.by(() => {
		if (!can) return t('voice.transcript.noCall');
		if (!callSettings.current.transcript && !lines.length) return t('voice.transcript.off');
		return t('none.captions');
	});

	let box = $state<HTMLElement>();
	/** Scrolled back to read: new lines wait below rather than pull it down. */
	let back = false;
	function scrolled() {
		if (box) back = box.scrollHeight - box.scrollTop - box.clientHeight > box.clientHeight / 4;
	}
	$effect(() => {
		if ((lines.length || talking.length) && !search && box && !back)
			box.scrollTop = box.scrollHeight;
	});
</script>

{#snippet said(part: TranscriptPart)}
	<ol>
		{#each part.runs as run (run[0].id)}
			<li>
				<span class="who">
					<PlayerBadge name={nameOf(run[0]) as PlayerName} colour={call?.colours[run[0].speaker]} />
					{#if run[0].inPrivate}<span class="private"
							><Icon name="lock" /> {t('voice.talk.title')}</span
						>{/if}
					<time>{chatTime(run[0].at)}</time>
				</span>
				{#each run as line (line.id)}<p>{line.text}</p>{/each}
			</li>
		{/each}
	</ol>
{/snippet}

<div class="transcript" data-testid="transcript">
	<div class="top">
		<SearchField
			label={t('voice.transcript.search')}
			placeholder={t('voice.transcript.search')}
			bind:value={search}
		/>
	</div>
	<!-- A keyboard scrolls it too, so it takes focus. The strip reads new lines out when it shows. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="lines"
		role="log"
		aria-label={t('voice.transcript.title')}
		aria-live={callSettings.current.captions ? 'off' : 'polite'}
		tabindex="0"
		bind:this={box}
		{@attach moreGlow}
		onscroll={scrolled}
	>
		{#each parts as part, i (i)}
			{#if part.phase}
				<Collapsible
					title={phaseText(part.phase)}
					level={3}
					count={part.count}
					forceOpen={!!search}
				>
					{@render said(part)}
				</Collapsible>
			{:else}{@render said(part)}{/if}
		{:else}
			{#if !talking.length}
				{#if can && captionsModel.state !== 'ready'}<CaptionsDownload turnsOn="transcript" />{/if}
				<NoneState as="div" icon="transcript" text={none} fill />
			{/if}
		{/each}
		<!-- Hidden from screen readers, which read the line itself when it comes. -->
		{#each talking as speaker (speaker)}
			<p class="talking" aria-hidden="true" data-testid="talking">
				<PlayerBadge
					name={(call?.names[speaker] ?? '') as PlayerName}
					colour={call?.colours[speaker]}
				/>
				<TalkingDots />
			</p>
		{/each}
	</div>
	<div class="foot">
		<CaptionSettings call={can ? call : undefined} turnsOn="transcript" />
	</div>
</div>

<style>
	.transcript {
		display: flex;
		flex: 1;
		flex-direction: column;
		block-size: 100%;
		min-block-size: 0;
	}
	.top {
		display: grid;
		gap: var(--space-2);
		padding: 0 var(--pane-gutter, 0rem) var(--space-2);
	}
	/* Its gutter is inside its scroll box, so the scroll bar sits on the pane's edge. */
	.lines {
		flex: 1;
		min-block-size: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-gutter: stable;
		padding-inline: var(--pane-gutter, 0rem);
	}
	.lines:focus-visible {
		outline: 3px solid var(--focus); /* px-ok: the focus ring */
		outline-offset: -3px; /* px-ok: the focus ring, inside its box */
	}
	ol {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: var(--space-2) 0 var(--space-3);
		list-style: none;
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-block-end: 0.2rem;
	}
	.private {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.3em;
		color: var(--heading);
		font-size: 0.85rem;
	}
	time {
		flex: none;
		margin-inline-start: auto;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
		line-height: calc(1.4 * var(--line-spacing));
	}
	p + p {
		margin-block-start: 0.2rem;
	}
	.talking {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-block-end: var(--space-2);
		color: var(--on-surface-muted);
	}
	.foot {
		padding: var(--space-2) var(--pane-gutter, 0rem);
		border-block-start: 1px solid var(--border); /* px-ok: a hairline */
	}
</style>
