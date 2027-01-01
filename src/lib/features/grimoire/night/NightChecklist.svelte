<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { alignmentOf } from '#lib/core/model/index.ts';
	import { gameNightNumber } from '#lib/core/rules/game-phase.ts';
	import type { Night } from '#lib/core/model/overrides.ts';
	import { stepHolders } from '#lib/core/rules/night/board-steps.ts';
	import type { NightStep } from '#lib/core/rules/night/night-order.ts';
	import NightText from '#lib/features/reference/NightText.svelte';
	import type { ScriptNightRow } from '#lib/core/rules/night/script-night.ts';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import {
		reminderCopies,
		stepReminders,
		stepTokenCharacter,
		tokenRows
	} from '#lib/features/board/reminders.ts';
	import { placingAlignment } from '#lib/features/grimoire/board.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import type { PaneTokenAt, PaneTokenDrag } from '#lib/features/grimoire/hosting/pane-tokens.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { rootRem } from '#lib/ui/layout/beside.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TickButton from '#lib/ui/primitives/TickButton.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import NightProgress from './NightProgress.svelte';
	import { nightList } from './night-list.svelte.ts';
	import NightListButton from './NightListButton.svelte';
	import OutOfNightTag from './OutOfNightTag.svelte';
	import StepHead from './StepHead.svelte';
	import StepPiece from './StepPiece.svelte';
	import { isBookend, outOfNight, seatName, stepName } from './night-steps.ts';
	import type { NightWalk } from './night-walk.svelte.ts';

	/**
	 * Tonight as a checklist, what the pane's Night tab opens on (Trevor, 2026-12-22, "A:
	 * Checklist first"): each step's tick, its character and player, and its reminder token. A
	 * tap on the character opens the step (GuidedStep); a tap on the token puts it in hand, to
	 * place without opening anything. Beside the pane's rail on a small laptop the player goes
	 * under the character, so neither name is cut. Every row is there from the start, so nothing
	 * moves as the night is run.
	 *
	 * The head's icon lists the whole script instead (NightListButton): the characters who don't
	 * wake tonight join in their place, in full colour (Trevor, 2026-12-31), with a badge saying why
	 * and nothing to tick. The night, its count
	 * and End night stay tonight's own.
	 */
	interface Props {
		grimoire: Grimoire;
		walk: NightWalk;
		night: Night;
		/** A row's token tapped: in hand, to place on a seat or move there. */
		onPlace: (
			step: NightStep,
			reminder: { characterId: CharacterId; label: string },
			at?: PaneTokenAt
		) => void;
		/** The last step was ticked: the board points at End night. */
		onDone: () => void;
		onEndNight: () => void;
		/** A token dragged onto the board, beside it. */
		onDrag?: PaneTokenDrag;
	}

	let { grimoire, walk, night, onPlace, onDone, onEndNight, onDrag }: Props = $props();

	const game = $derived(grimoire.game);
	const characters = $derived(grimoire.open.characters);
	const steps = $derived(walk.checklist);
	const list = $derived(nightList.current);
	const rows = $derived(
		list === 'tonight'
			? steps.map((step): ScriptNightRow => ({ step, state: 'wakes' }))
			: walk.script(night).filter((row) => !isBookend(row.step))
	);
	/** The rows' scroll box. */
	let box = $state<HTMLElement>();
	const done = $derived(steps.filter((s) => grimoire.isNightStepDone(night, s)).length);
	/** The rows' width in px: a narrow row has no room for two names side by side. */
	let width = $state(0);
	const narrow = $derived(width > 0 && width < 23 * rootRem());
	const total = $derived(reminderCopies(game, characters, grimoire.copies, grimoire.bankCopies));

	/**
	 * The one token a row offers: the next of the step's tokens tonight still to place, else the
	 * first, to move. The rest are in the step.
	 */
	function tokenOf(step: NightStep) {
		const character = stepTokenCharacter(step, characters);
		// A jinx's night choice places none of its character's reminders (JinxChoiceStep).
		if (!character || step.jinxChoice) return undefined;
		const { labels } = stepReminders(character.id, night, character);
		const rows = tokenRows(game, character, total).filter((r) => labels.includes(r.label));
		const row = rows.find((r) => !r.at) ?? rows[0];
		return row && { ...row, character };
	}
</script>

<!-- data-walk: tonight's walk-through, as the strip and the open step are. -->
<section
	class="checklist"
	aria-label={night === 'first' ? 'First night' : 'Other nights'}
	data-testid="night-checklist"
	data-walk
>
	<StepHead {night} tonight={gameNightNumber(game)}>
		{#snippet list()}<NightListButton {box} />{/snippet}
	</StepHead>
	<ol {@attach moreGlow} bind:this={box} bind:clientWidth={width}>
		{#each rows as { step, state } (step.id)}
			{@const out = outOfNight(state)}
			{@const holders = stepHolders(game, step, characters)}
			{@const one = !step.storytellerAbility && holders.length === 1 ? holders[0] : undefined}
			<!-- The player goes under the character where the band has no room for both names. -->
			{@const under = narrow || !!out}
			{@const ticked = grimoire.isNightStepDone(night, step)}
			{@const token = out ? undefined : tokenOf(step)}
			<li data-step-row={stepName(step)} data-place={step.id}>
				{#if out}<span></span>{:else}<TickButton
						label={t('day.nightStepDone', { step: stepName(step) })}
						checked={ticked}
						disabled={grimoire.open.viewOnly}
						onChange={() => walk.tick(step) || onDone()}
					/>{/if}
				{#snippet why()}{#if out}<OutOfNightTag why={out} />{/if}{/snippet}
				<span class="piece" class:ticked class:out>
					<StepPiece
						{step}
						template="name"
						alignment={one && step.character ? alignmentOf(game, one) : undefined}
						playerName={one && !under ? seatName(game, one) : undefined}
						info={!!out}
						tags={out ? why : undefined}
						onclick={out ? undefined : () => walk.openStep(step)}
					>
						{#if step.storytellerAbility}<span class="who">{t('day.storyteller')}</span
							>{:else if holders.length > (under ? 0 : 1)}<span class="who"
								>{#each holders as seatId (seatId)}<PlayerBadge
										name={seatName(game, seatId)}
									/>{/each}</span
							>{/if}
					</StepPiece>
				</span>
				{#if !out}<span class="token" class:off={token && !token.at}
						>{#if token}{@const reminder = {
								characterId: token.character.id,
								label: token.label
							}}<BoardReminder
								label={token.label}
								character={token.character}
								alignment={placingAlignment(game, token.character.id, characters)}
								ariaLabel={`${token.label} token`}
								disabled={grimoire.open.viewOnly}
								onTap={() => onPlace(step, reminder, token.at)}
								onDrag={onDrag && ((x, y, end) => onDrag(reminder, token.at, x, y, end))}
								onCancel={onDrag && (() => onDrag(reminder, token.at, 0, 0, 'cancel'))}
							/>{/if}</span
					>{/if}
				{#if list === 'script'}<p class="text">
						{#if step.reminder && step.character}<NightText
								text={step.reminder}
								character={step.character}
								{night}
							/>{:else if step.reminder}{step.reminder}{:else}<NoneState inline />{/if}
					</p>{/if}
			</li>
		{:else}
			<NoneState as="li" icon="night" text={t('none.steps')} fill />
		{/each}
	</ol>
	<footer>
		<NightProgress
			count={done}
			total={steps.length}
			fill={steps.length > 0 ? done / steps.length : 0}
			shown={steps.length > 0}
		/>
		<Button icon="day" data-testid="step-end-night" onclick={onEndNight}>{t('day.endNight')}</Button
		>
	</footer>
</section>

<style>
	.checklist {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	ol {
		flex: 1;
		min-height: 0;
		margin: 0;
		/* The pane's inset inside the scroll box (StorytellerPane). */
		padding: 0 var(--pane-gutter, 0rem);
		overflow-y: auto;
		list-style: none;
		/* Room kept for the scrollbar, so nothing moves as it comes and goes (Trevor, 2026-11-17). */
		scrollbar-gutter: stable;
		overscroll-behavior: contain;
	}
	/* The tick, the character with its player, and the token's column, there with or without one. */
	li {
		display: grid;
		grid-template-columns: var(--tap-target) minmax(0, 1fr) calc(1.45 * var(--tap-target));
		align-items: center;
		min-block-size: calc(1.3 * var(--tap-target));
		padding-block: var(--space-1);
		border-bottom: var(--card-border);
		--character-ring: var(--tap-target);
	}
	/* No token to place: the band has its column too, room for the badge beside the name. */
	.out {
		grid-column: 2 / -1;
	}
	.ticked,
	.off {
		opacity: 0.55;
	}
	.token {
		display: grid;
		justify-items: center;
	}
	/* Under the row, as wide as the character and its token together. */
	.text {
		grid-column: 2 / -1;
		margin: 0;
		padding-block: var(--space-1);
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		min-width: 0;
		color: var(--on-surface-muted);
	}
	footer {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		/* The pane's side inset (StorytellerPane), as a step's foot. */
		margin-inline: var(--pane-gutter, 0rem);
		padding-block: var(--space-2);
		border-top: var(--card-border);
	}
</style>
