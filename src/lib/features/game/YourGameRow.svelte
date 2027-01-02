<script lang="ts">
	import type { GamePreview } from '#lib/features/room/room-preview.ts';
	import ResumeGameRow from '#lib/features/room/ResumeGameRow.svelte';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import { lastGameCard, lastGameHref, openLastGame, type LastGame } from './last-game.svelte.ts';

	/**
	 * A game to go back to in a list that mixes them (Your games and its See all): the last game's
	 * card, saying which part this device plays. `room` is what the game's room plays now
	 * (recentPreviews), and `mode` its game mode and special rules.
	 */
	let { game, room, mode }: { game: LastGame; room?: GamePreview | null; mode?: string } = $props();

	const when = $derived(
		new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium', timeStyle: 'short' })
	);
	const card = $derived.by(() => {
		const shown = lastGameCard(game, when);
		if (game.kind === 'storyteller')
			return { ...shown, line: t('shell.home.asStoryteller', { line: shown.line }) };
		if (game.kind !== 'room') return shown;
		return {
			...shown,
			name: room?.name || shown.name,
			...(room?.logo ? { logo: room.logo } : {}),
			line: room?.storyteller
				? t('shell.home.asPlayerWith', { name: room.storyteller })
				: t('shell.home.asPlayer', { code: shown.line })
		};
	});
</script>

<ResumeGameRow
	{...card}
	{mode}
	logoRoom={!!card.logo}
	empty={t('room.noGameYet')}
	href={lastGameHref(game)}
	onclick={() => void openLastGame(game)}
/>
