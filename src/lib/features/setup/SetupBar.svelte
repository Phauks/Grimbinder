<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GameId } from '#lib/core/model/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SetupNav from './SetupNav.svelte';

	/**
	 * Character selection's bar. Back is the step before (Trevor, 2026-12-23), and from the first
	 * one New game while nothing has happened yet (Trevor, 2026-10-23), else the board. A mode that deals no bag (Sushi Buffet, Whale Buffet) goes on
	 * to its draft or choice instead of Build bag (Trevor, 2026-10-29: "still show the same
	 * screen").
	 */
	interface Props {
		gameId: GameId;
		/** Nothing has happened yet, so the first step's Back leaves the game. */
		unbegun: boolean;
		/** The step before this one; none on the first step of a game that has begun. */
		back?: { label: string; open: () => void };
		/** The next step's label for a mode that deals no bag; Build bag otherwise. */
		deal?: string;
		disabled: boolean;
		sameBag: boolean;
		/** What follows a bag already built, when that isn't its draw (a town's: the next town). */
		afterBag?: string;
		onNext: () => void;
		/** The step of this screen after this one, which the main button opens before the bag. */
		step?: { label: string; open: () => void };
		onBoard: () => void;
	}

	let { gameId, unbegun, back, deal, disabled, sameBag, afterBag, onNext, step, onBoard }: Props =
		$props();
</script>

<SetupNav
	backHref={resolve('/game/[gameId]', { gameId })}
	onBack={back?.open}
	backLabel={back?.label ?? t('setup.grimoire')}
>
	{#snippet next()}
		<span class="next">
			<!-- The board without a bag, for a Storyteller who hands tokens out on it; always
			     here, so the bar never changes. -->
			{#if unbegun}<IconButton
					icon="grimoire"
					label={t('setup.grimoire')}
					disabled={deal !== undefined}
					onclick={onBoard}
					data-testid="setup-to-board"
				/>{/if}
			<Button
				variant="accent"
				icon={deal || step ? 'forward' : 'bag'}
				disabled={disabled && !step}
				onclick={step?.open ?? onNext}
				data-testid="setup-next"
				>{step?.label ??
					deal ??
					(sameBag ? (afterBag ?? t('setup.continueDraw')) : t('setup.buildBag'))}</Button
			>
		</span>
	{/snippet}
</SetupNav>

<style>
	.next {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
</style>
