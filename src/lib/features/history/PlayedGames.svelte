<script lang="ts">
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { winRate } from '#lib/core/stats/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { ALL_GAMES, gameName, gameTeams, teamName, teamSide } from './history-games.ts';
	import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
	import { forgetPlayed } from './played-games.ts';
	import PlayedStoryDialog from './PlayedStoryDialog.svelte';

	/**
	 * History as a player (Trevor, 2026-12-23): the finished games they played in, how often
	 * they won, and each game with the character they were. A game opens to its story.
	 */
	interface Props {
		games: readonly PlayedGame[];
		/** The Game drop-down's choice. */
		game: string;
		/** A game was deleted. */
		onForget: () => void;
	}
	let { games, game, onForget }: Props = $props();

	$effect(() => void loadOfficialData().catch((e: unknown) => reportError(e, { area: 'history' })));
	const characters = $derived(
		new Map(officialData.current?.characters.map((c) => [c.id as string, c]) ?? [])
	);

	const shown = $derived(
		games.filter((g) => game === ALL_GAMES || g.game === game).sort((a, b) => b.endedAt - a.endedAt)
	);
	const kinds = $derived(new Set(shown.map((g) => g.game)));
	/** Known only with a winner and the side this player was on. */
	const decided = (g: PlayedGame) => !!g.winner && !!g.me.alignment;
	const won = (g: PlayedGame) => decided(g) && g.winner === g.me.alignment;
	const card = (label: string, of: readonly PlayedGame[]) => {
		const wins = of.filter(won).length;
		const rate = winRate(wins, of.filter(decided).length);
		return {
			label,
			value: intl.number(wins),
			...(rate === undefined ? {} : { share: intl.number(rate, { style: 'percent' }) })
		};
	};
	const stats = $derived([
		{ label: t('history.games'), value: intl.number(shown.length) },
		card(t('history.youWon'), shown),
		// Each side's own only among one game's, whose sides they are.
		...(kinds.size === 1
			? gameTeams([...kinds][0]).map((team) =>
					card(
						t('history.wonAs', { team: team.name }),
						shown.filter((g) => g.me.alignment === team.id)
					)
				)
			: [])
	]);
	const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

	let opened = $state.raw<PlayedGame>();
	let open = $state(false);
	let deleting = $state.raw<PlayedGame>();
	let deleteOpen = $state(false);
	async function confirmDelete() {
		deleteOpen = false;
		if (deleting) await forgetPlayed(deleting.gameId);
		deleting = undefined;
		onForget();
	}
</script>

<PageSection title={t('history.summary')}><StatCards {stats} testid="played-summary" /></PageSection
>
<section aria-labelledby="played-games">
	<h2 id="played-games">{t('history.games')}</h2>
	{#if !shown.length}<NoneState icon="history" text={t('none.games')} />{/if}
	<ul data-testid="played-games">
		{#each shown as played (played.gameId)}
			{@const { me, winner } = played}
			<li>
				<button
					type="button"
					class="open"
					onclick={() => {
						opened = played;
						open = true;
					}}
				>
					<ScriptName name={played.script} logo={played.logo}
						>{#snippet sub()}<span class="sub"
								>{#if kinds.size > 1}{gameName(played.game)} ·
								{/if}{#if decided(played)}<b
										>{t(won(played) ? 'history.youWon' : 'history.youLost')}</b
									>{/if}{#if me.characterId}<CharacterPiece
										template="badge"
										characterId={me.characterId}
										character={characters.get(me.characterId)}
										alignment={me.alignment}
										interactive={false}
									/>{/if}{#if !winner}{t(
										'history.noWinner'
									)}{:else if !decided(played)}<AlignmentPill
										alignment={winner}
										tone={teamSide(played.game, winner)}
										text={t('history.teamWon', { team: teamName(played.game, winner) })}
									/>{/if}<span
									>{[
										...(played.day ? [phaseText({ kind: 'day', number: played.day })] : []),
										...(played.storyteller ? [played.storyteller] : []),
										when.format(played.endedAt)
									].join(' · ')}</span
								></span
							>{/snippet}</ScriptName
					>
				</button>
				<DeleteButton
					label={t('history.deletePlayed', {
						name: played.script ?? gameName(played.game),
						when: when.format(played.endedAt)
					})}
					onclick={() => {
						deleting = played;
						deleteOpen = true;
					}}
				/>
			</li>
		{/each}
	</ul>
</section>

{#if opened}<PlayedStoryDialog bind:open played={opened} />{/if}
<ConfirmDialog
	bind:open={deleteOpen}
	title={t('history.deletePlayedTitle')}
	danger
	onConfirm={confirmDelete}
/>

<style>
	section {
		display: grid;
		gap: var(--space-3);
	}
	h2 {
		margin: 0;
		font-size: 1.3rem;
	}
	ul {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.open {
		flex: 1;
		min-width: 0;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.open:hover {
		background: var(--surface-selected);
	}
	.sub {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
</style>
