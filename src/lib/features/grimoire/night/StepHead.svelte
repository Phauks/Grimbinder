<script lang="ts">
	import type { Snippet } from 'svelte';
	import { nightLabel, nightOrderLabel } from '#lib/features/reference/game-words.svelte.ts';
	import type { Night } from '#lib/core/model/overrides.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import { useNightSend } from '#lib/features/show/night-send.svelte.ts';
	import BusyStatus from '#lib/features/show/BusyStatus.svelte';
	import StepFocusSetting from './StepFocusSetting.svelte';

	/**
	 * The top of the pane's night step: which night it is, or on the script's night order its name, and Show to player at the far end
	 * (Trevor, 2026-11-16); which step it is shows at the foot (StepFoot). No Info tokens: the toolbar has it. On
	 * tonight's walk-through, the strip's Character reminders (⋯) and ✕ that closes the step to
	 * tonight's checklist, which has the same head without the eye or the ✕ (NightChecklist).
	 */
	interface Props {
		night: Night;
		/** No character to show for this step. */
		noShow?: boolean;
		/** Show to player; the checklist has none. */
		onShow?: () => void;
		/** Tonight's number, on tonight's walk-through: the heading, and Character reminders is offered. */
		tonight?: number;
		/** What the checklist shows, before the ⋯ (NightListButton). */
		list?: Snippet;
		/** Back to tonight's checklist. */
		onList?: () => void;
	}

	let { night, noShow = false, onShow, list, tonight, onList }: Props = $props();
	/** An open step's sender; the checklist has none, and its switch counts there (BusyNightSwitch). */
	const send = useNightSend();
	let focusOpen = $state(false);
	let focusButton = $state<HTMLElement>();
</script>

<header class="head">
	<h2>{tonight === undefined ? nightOrderLabel(night) : nightLabel(tonight)}</h2>
	<span class="end">
		{#if onShow}<IconButton
				icon="showToPlayer"
				label="Show to player"
				disabled={noShow}
				onclick={onShow}
			/>{/if}
		{@render list?.()}
		{#if tonight !== undefined}<span bind:this={focusButton}
				><IconButton
					icon="more"
					label="Character reminders"
					onclick={() => (focusOpen = !focusOpen)}
				/></span
			>{/if}
		{#if onList}<IconButton
				icon="close"
				label={t('day.nightChecklist')}
				onclick={onList}
				data-testid="night-to-list"
			/>{/if}
	</span>
</header>
{#if send?.on && send.busy.on}<div class="busy">
		<BusyStatus busy={send.busy} game={send.game} />
	</div>{/if}

<Popover bind:open={focusOpen} title="Character reminders" anchor={focusButton}>
	<StepFocusSetting />
</Popover>

<style>
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		/* The pane's side inset (StorytellerPane). */
		margin-inline: var(--pane-gutter, 0rem);
		/* The drop-down's box stays clear of the band under it. */
		margin-bottom: var(--space-2);
	}
	.busy {
		margin: 0 var(--pane-gutter, 0rem) var(--space-2);
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.1rem;
	}
	.end {
		display: flex;
		margin-inline-start: auto;
	}
</style>
