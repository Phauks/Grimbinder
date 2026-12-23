<script lang="ts">
	import { onDestroy } from 'svelte';
	import { gameCharacters } from '#lib/core/data/game-characters.ts';
	import { PAUSE_OFFERS } from '#lib/core/data/ruleset/parts/narrator.ts';
	import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
	import { isNightMarker, MARKER_TEXT } from '#lib/core/rules/night/night-order.ts';
	import { setAt } from '#lib/core/modes/builder.ts';
	import { everyNight, narrateNight, type NarratedStep } from '#lib/core/rules/night/narration.ts';
	import {
		CADENCE,
		lineAsRead,
		phrasesOf,
		type Cadence,
		type OwnPause
	} from '#lib/core/voice/narrator-voice.ts';
	import { officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { Rehearsal } from '#lib/features/narrator/rehearsal.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import BuilderPart from './BuilderPart.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import type { PieceProps } from './designer-pieces.ts';
	import { gameNight } from './flow-pages.ts';
	import { secondsText } from './seconds-text.ts';

	/**
	 * How the app reads a game's night (Trevor picked A, 2026-12-23: "On the lines themselves"):
	 * the usual pauses as drop-downs, then the night's lines with every pause between their
	 * phrases, each one to press and change alone, and any step to hear.
	 */
	let { designer, section }: Pick<PieceProps, 'designer' | 'section'> = $props();

	const base = $derived(designer.baseGame);
	const parts = $derived(partsAsPlayed(designer.gameParts, base?.parts));
	/** The pauses in play; the part's own while it reads, so one being fixed never hides the lines. */
	const cadence = $derived<Cadence>(parts.narrator ?? CADENCE);
	const hosted = $derived(parts.host?.by === 'person');
	const noNight = $derived(!!parts.rounds && !parts.rounds.phases.some((p) => p.runs === 'night'));

	/** The characters whose lines are read: the file's own, or those of the game it changes. */
	const cast = $derived.by(() => {
		const data = officialData.current;
		if (designer.cast.length || !base || !data) return designer.cast;
		return gameCharacters(base.id, data);
	});
	const steps = $derived.by((): NarratedStep[] => {
		if (hosted || noNight) return [];
		const night = (which: 'first' | 'other') =>
			narrateNight(
				gameNight(parts, which, parts.setup?.min ?? 1, { cast }, officialData.current),
				cadence
			);
		return everyNight(night('first'), night('other'));
	});
	const nameOf = (step: NarratedStep) =>
		step.name ?? (isNightMarker(step.id) ? MARKER_TEXT[step.id].name : step.id);

	const rehearsal = new Rehearsal(() =>
		toast(t('narrator.design.ownVoice'), t('narrator.design.ownVoiceLine'))
	);
	onDestroy(() => rehearsal.stop());
	// The lines played are gone: another game was opened, or the app no longer reads this one.
	$effect(() => {
		if (steps.length === 0) rehearsal.stop();
	});

	/** The pause being changed: after phrase `phrase` of `line`, and the lines Play reads. */
	interface At {
		line: string;
		phrase: number;
		text: string;
		play: readonly string[];
	}
	let at = $state<At>();
	let open = $state(false);
	let anchor = $state<HTMLElement>();
	const LINE = 'line';
	$effect(() => {
		if (!open && rehearsal.playing === LINE) rehearsal.stop();
	});

	const isAt = (pause: OwnPause, { line, phrase }: Pick<At, 'line' | 'phrase'>) =>
		pause.phrase === phrase && lineAsRead(pause.line) === lineAsRead(line);
	const ownOf = (line: string, phrase: number) =>
		cadence.pauses?.some((p) => isAt(p, { line, phrase })) ?? false;
	const seconds = $derived(at ? (phrasesOf(at.line, cadence)[at.phrase - 1]?.pause ?? 0) : 0);

	/** Sets one pause, or gives it back to the usual ones. */
	function setPause(here: At, next: number | undefined) {
		const pauses = [
			...(cadence.pauses ?? []).filter((p) => !isAt(p, here)),
			...(next === undefined
				? []
				: [{ line: lineAsRead(here.line), phrase: here.phrase, seconds: next }])
		];
		designer.setGamePart(
			'narrator',
			setAt(cadence, ['pauses'], pauses.length ? pauses : undefined)
		);
	}
</script>

{#snippet spoken(line: string, next: string | undefined)}
	{@const phrases = phrasesOf(line, cadence)}
	<p class="line">
		{#each phrases as { text, pause }, i (i)}
			{text}
			<button
				type="button"
				class="pause"
				data-own={ownOf(line, i + 1) ? '' : undefined}
				aria-label={t('narrator.design.pauseNow', { phrase: text, seconds: secondsText(pause) })}
				aria-haspopup="dialog"
				onclick={(e) => {
					anchor = e.currentTarget;
					// The last pause is heard before the line that follows it.
					const last = i === phrases.length - 1;
					at = { line, phrase: i + 1, text, play: last && next ? [line, next] : [line] };
					open = true;
				}}><span>{t('narrator.design.short', { count: pause })}</span></button
			>
		{/each}
	</p>
{/snippet}

{#if section.part}
	<BuilderPart
		part={section.part}
		root="game"
		value={designer.gameParts.narrator}
		base={base ? { value: base.parts.narrator, game: base.name } : undefined}
		start={CADENCE}
		without="pauses"
		tight
		problems={section.problems}
		onChange={(v) => designer.setGamePart('narrator', v)}
		onGuide={designer.guide}
	>
		<BuilderRow label={t('narrator.design.hear')}>
			<Button
				variant="field"
				icon={rehearsal.playing === 'night' ? 'soundStop' : 'soundPlay'}
				disabled={steps.length === 0}
				onclick={() => rehearsal.toggle('night', steps, cadence)}
			>
				{t(rehearsal.playing === 'night' ? 'narrator.design.stop' : 'narrator.design.night')}
			</Button>
		</BuilderRow>
		<div class="wide" data-testid="narrator-lines">
			<h3>{t('narrator.design.lines')}</h3>
			{#if hosted || noNight}
				<p class="hint">
					{hosted ? t('narrator.design.hosted') : t('narrator.design.noNight')}
				</p>
			{:else}
				<ol class="steps">
					{#each steps as step, n (step.id)}
						{@const name = nameOf(step)}
						{@const key = `step:${step.id}`}
						{@const on = rehearsal.playing === key}
						{@const lines = [...step.wake, ...step.sleep, ...(steps[n + 1]?.wake ?? [])]}
						<li class="step" data-step={step.id}>
							<IconButton
								icon={on ? 'soundStop' : 'soundPlay'}
								label={t(on ? 'narrator.design.stopStep' : 'narrator.design.play', { step: name })}
								onclick={() => rehearsal.toggle(key, [step], cadence)}
							/>
							<div class="words">
								<strong>{name}</strong>
								{#each step.wake as line, i (i)}{@render spoken(line, lines[i + 1])}{/each}
								{#if step.name}
									<p class="act">{t('narrator.design.act', { count: step.seconds })}</p>
								{/if}
								{#each step.sleep as line, i (i)}
									{@render spoken(line, lines[step.wake.length + i + 1])}
								{/each}
							</div>
						</li>
					{/each}
				</ol>
			{/if}
		</div>
	</BuilderPart>
{/if}

<Popover
	bind:open
	title={t('narrator.design.pauseAfter', { phrase: at?.text ?? '' })}
	{anchor}
	wide
>
	{#if at}
		{@const here = at}
		{@const on = rehearsal.playing === LINE}
		<div class="one">
			<NumberSelect
				label={t('narrator.design.pauseAfter', { phrase: here.text })}
				hideLabel
				value={seconds}
				max={Math.max(...PAUSE_OFFERS)}
				values={PAUSE_OFFERS}
				format={secondsText}
				onchange={(n) => setPause(here, n)}
			/>
			<IconButton
				icon={on ? 'soundStop' : 'soundPlay'}
				label={t(on ? 'narrator.design.stopLine' : 'narrator.design.playLine')}
				outlined
				onclick={() =>
					rehearsal.toggle(
						LINE,
						[{ id: LINE, wake: [...here.play], seconds: 0, sleep: [] }],
						cadence
					)}
			/>
			<Button
				variant="field"
				disabled={!ownOf(here.line, here.phrase)}
				onclick={() => setPause(here, undefined)}
			>
				{t('narrator.design.reset')}
			</Button>
		</div>
	{/if}
</Popover>

<style>
	.wide {
		grid-column: 1 / -1;
		min-width: 0;
	}
	h3 {
		margin: var(--space-2) 0 var(--space-1);
		font-size: 1rem;
	}
	.hint {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.steps {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.step {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2);
		padding-block: var(--space-2);
		border-top: 1px solid var(--border); /* px-ok: hairline */
	}
	/* What is read aloud is words, not the file's code. */
	.words,
	.hint {
		font-family: var(--font-ability);
	}
	.words > strong {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
	}
	.line {
		margin: 0;
		line-height: var(--tap-target);
	}
	.pause {
		vertical-align: middle;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		margin-inline: 0 var(--space-1);
		padding: 0;
		border: 0;
		background: none;
		color: var(--on-surface-muted);
		font: inherit;
		font-size: 0.85em;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	/* One width whatever the number, so the words around them sit evenly. */
	.pause span {
		min-width: 3.6em;
		text-align: center;
		padding: 0.1em 0.6em;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: 99rem;
		background: var(--surface-raised);
		line-height: calc(1.5 * var(--line-spacing));
	}
	/* A pause of its own stands out from the usual ones. */
	.pause[data-own] span {
		border-color: var(--accent-edge);
		color: var(--on-surface);
		font-weight: 700;
	}
	.act {
		margin: 0;
		padding-block: var(--space-1);
		color: var(--on-surface-muted);
		font-style: italic;
	}
	.one {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
