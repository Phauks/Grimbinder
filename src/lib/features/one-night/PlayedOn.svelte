<script lang="ts">
	import type { TableGame } from '#lib/features/modes/game-choice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { PLAYED_ON, PLAYED_ON_BUILT, playedOn, type PlayedOn } from './played-on.svelte.ts';

	/**
	 * How the table plays (Trevor, 2026-12-18: "If everyone had their own computer the one phone
	 * doesn't make sense. Design for multiple options"): one phone passed round, each player's own
	 * device in a room, or online over a call. Every way is listed, the ones a game can't play
	 * yet switched off, so nothing moves when they arrive. A game whose own devices are built
	 * (`game`, One Night and Cheese Thief, core/one-night/*-party.ts) remembers the choice; the
	 * word games play on one phone for now.
	 */
	interface Props {
		game?: TableGame;
	}

	let { game }: Props = $props();
	const built = $derived<readonly PlayedOn[]>(game ? PLAYED_ON_BUILT : ['phone']);
</script>

<PageSection title={t('one-night.playedOn')}>
	<Select
		label={t('one-night.playedOn')}
		hideLabel
		value={game ? playedOn.get(game) : 'phone'}
		options={PLAYED_ON.map((on) => ({
			value: on,
			label: t(`one-night.on.${on}`),
			description: t(`one-night.on.${on}Line`),
			disabled: !built.includes(on)
		}))}
		onChange={(v) => game && playedOn.set(game, v as PlayedOn)}
		testid="played-on"
	/>
</PageSection>
