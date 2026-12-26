<script lang="ts">
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import type { GameId } from '#lib/core/model/index.ts';
	import { canBeSlow, NEW_SLOW_GAME, SLOW_DAYS, type SlowGame } from '#lib/core/sync/slow-game.ts';
	import { openedByBack, readDraft, saveDraft } from '#lib/features/modes/new-game-draft.ts';
	import { withRoomHost } from '#lib/features/room/host-later.ts';
	import { startSlowGame } from '#lib/features/room/slow-room.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';

	/**
	 * New game's Pace card (plan M198; Trevor, 2026-12-25, "Build all seven steps"): a slow game is
	 * played by text over weeks, a day of it lasting one to three. Off, kept in place and saying
	 * why (`off`), for a game that can't be played so.
	 */
	interface Props {
		/** The game chosen; none while its script loads. */
		ruleset: Ruleset | undefined;
		/** Why no game can be slow with what else is chosen. */
		off?: string;
	}
	let { ruleset, off }: Props = $props();

	const kept = openedByBack() ? readDraft().slow : undefined;
	let on = $state(!!kept);
	let slow = $state.raw<SlowGame>(kept ?? NEW_SLOW_GAME);
	const why = $derived(
		off ?? (ruleset && !canBeSlow(ruleset) ? t('modes.newGame.notYet') : undefined)
	);
	const chosen = $derived(on && !why);
	const lengths = $derived(
		SLOW_DAYS.map((days) => ({ value: String(days), label: t('modes.pace.days', { count: days }) }))
	);
	const daysOf = (value: string) => SLOW_DAYS.find((days) => String(days) === value) ?? slow.days;

	/** Called with the game just made, before its screens open. */
	export async function start(gameId: GameId): Promise<void> {
		if (!chosen) return;
		const pace = slow;
		saveDraft({ slow: pace });
		await withRoomHost((host) => startSlowGame(host, gameId, pace));
	}
</script>

<PageSection title={t('modes.pace')} card>
	<div class="pace" data-testid="new-game-pace">
		<Toggle
			label={t('modes.pace.slow')}
			checked={chosen}
			disabled={!!why}
			note={why ?? t('modes.pace.byText')}
			onChange={(value) => (on = value)}
		/>
		<div class="lengths">
			<Select
				label={t('modes.pace.day')}
				value={String(slow.days)}
				options={lengths}
				disabled={!chosen}
				onChange={(value) => (slow = { ...slow, days: daysOf(value) })}
			/>
			<Select
				label={t('modes.pace.night')}
				value={String(slow.nights)}
				options={lengths}
				disabled={!chosen}
				onChange={(value) => (slow = { ...slow, nights: daysOf(value) })}
			/>
		</div>
		<Toggle
			label={t('slow.standIn')}
			description={t('modes.pace.standInHelp')}
			checked={chosen && !!slow.standIn}
			disabled={!chosen}
			onChange={(value) => {
				const { standIn: _was, ...rest } = slow;
				void _was;
				slow = value ? { ...rest, standIn: true } : rest;
			}}
		/>
	</div>
</PageSection>

<style>
	.pace {
		display: grid;
		gap: var(--space-3);
	}
	.lengths {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: end;
		gap: var(--space-3);
	}
</style>
