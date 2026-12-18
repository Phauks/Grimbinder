<script lang="ts">
	import type { TableGame } from '#lib/features/modes/game-choice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { PLAYED_ON, PLAYED_ON_BUILT, playedOn, type PlayedOn } from './played-on.svelte.ts';

	/**
	 * How the table plays (Trevor, 2026-12-18: "If everyone had their own computer the one phone
	 * doesn't make sense. Design for multiple options"): one phone passed round, or each player's
	 * own device in a room, the host's device keeping no one's card; online play over a call is
	 * listed, switched off, until it is built, so nothing moves when it arrives. Every way runs
	 * the same moves (core/one-night/*-party.ts).
	 */
	interface Props {
		game: TableGame;
	}

	let { game }: Props = $props();
</script>

<PageSection title={t('one-night.playedOn')}>
	<Select
		label={t('one-night.playedOn')}
		hideLabel
		value={playedOn.get(game)}
		options={PLAYED_ON.map((on) => ({
			value: on,
			label: t(`one-night.on.${on}`),
			description: t(`one-night.on.${on}Line`),
			disabled: !PLAYED_ON_BUILT.includes(on)
		}))}
		onChange={(v) => playedOn.set(game, v as PlayedOn)}
		testid="played-on"
	/>
</PageSection>
