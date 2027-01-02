<script lang="ts">
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import type { SourceLink } from '#lib/core/modes/index.ts';
	import { LATEST, type VersionOption } from '#lib/features/workshop/game-versions.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { gamesLike, playersOfGame } from './game-choice.ts';
	import { gameHostBy } from './game-host.ts';
	import GameCard from './GameCard.svelte';
	import GamePicture from './GamePicture.svelte';
	import ModeValue from './ModeValue.svelte';
	import { teamWins } from './win-words.ts';

	/**
	 * What a game is, first on its page (plan M272): its picture, what it's about, and the same facts
	 * in the same places for every game, with games like it under them to compare.
	 */
	interface Props {
		game: string;
		about: string | undefined;
		/** Its makers who have a page of their own; the rest are only named at the top. */
		authors: readonly SourceLink[];
		sources: readonly SourceLink[];
		/** The game as the chosen script plays it; none for one on its own screen. */
		ruleset: Ruleset | undefined;
		/** The script chosen, by name. */
		script: string | undefined;
		versions: readonly VersionOption[];
		version: string | undefined;
		onVersion: (version: string) => void;
		onChoose: (game: string) => void;
	}
	let {
		game,
		about,
		authors,
		sources,
		ruleset,
		script,
		versions,
		version,
		onVersion,
		onChoose
	}: Props = $props();

	/** The versions there are, apart from following the newest. */
	const kept = $derived(versions.filter((each) => each.value !== LATEST));
	/** As many as fit in one row where the page is wide. */
	const SHOWN = 5;
	const players = $derived(playersOfGame(game));
	const hostBy = $derived(gameHostBy(ruleset ?? game));
	const like = $derived(gamesLike(game));
	/** "More execution games": its first letter small, unless the word is capitals. */
	const inSentence = (words: string) =>
		/^\p{Lu}\p{Ll}/u.test(words) ? words[0].toLocaleLowerCase() + words.slice(1) : words;
</script>

{#snippet links(title: string, field: 'author' | 'source', all: readonly SourceLink[])}
	{#if all.length}
		<div class="row">
			<dt>{title}</dt>
			<dd data-testid="inspect-{field}s">
				{#each all as link (link.title + link.url)}<span class="item"
						><ModeValue {field} value={link} /></span
					>{/each}
			</dd>
		</div>
	{/if}
{/snippet}

<div class="about" data-testid="game-about">
	<div class="picture"><GamePicture {game} large /></div>
	<div class="words">
		{#if about}<p data-testid="inspect-about">{about}</p>{/if}
		<dl>
			<div class="row">
				<dt>{t('modes.players')}</dt>
				<dd>
					{players ? t('modes.game.playerRange', { ...players }) : t('modes.gamePage.anyNumber')}
				</dd>
			</div>
			<div class="row">
				<dt>{t('modes.gamePage.runBy')}</dt>
				<dd>{t(`modes.gamePage.${hostBy}`)}</dd>
			</div>
			{#if script}<div class="row">
					<dt>{t('modes.script')}</dt>
					<dd>{script}</dd>
				</div>{/if}
			{#if ruleset}<div class="row">
					<dt>{t('modes.gamePage.toWin')}</dt>
					<dd class="wins">
						{#each ruleset.alignments as team (team.id)}<span
								><b>{team.name}</b>: {teamWins(ruleset, team)}</span
							>{/each}
					</dd>
				</div>{/if}
			{@render links(t('modes.authors'), 'author', authors)}
			{@render links(t('modes.sources'), 'source', sources)}
			<!-- A Workshop game offers Latest and each version it keeps, once the Workshop says so:
			     the row is as tall either way, so nothing moves. -->
			<div class="row version" data-testid="new-game-version">
				<dt>{t('modes.game.versionLabel')}</dt>
				<dd>
					{#if kept.length > 1}<Select
							label={t('modes.game.versionLabel')}
							hideLabel
							value={version}
							options={[...versions]}
							onChange={onVersion}
						/>{:else}{(kept[0] ?? versions[0])?.label}{/if}
				</dd>
			</div>
		</dl>
	</div>
</div>
{#if like.games.length}
	<section data-testid="games-like">
		<h3>
			{like.category
				? t('modes.gamePage.more', { category: inSentence(like.category) })
				: t('modes.game.otherGames')}
		</h3>
		<ul>
			{#each like.games.slice(0, SHOWN) as { value, label } (value)}
				<li><GameCard game={value} name={label} onclick={() => onChoose(value)} /></li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.about {
		display: grid;
		gap: var(--space-4);
	}
	.picture {
		overflow: hidden;
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	p {
		margin: 0 0 var(--space-3);
	}
	dl {
		display: grid;
		margin: 0;
	}
	.row {
		display: grid;
		grid-template-columns: 6rem minmax(0, 1fr);
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-top: 1px solid var(--border);
	}
	.version {
		align-items: center;
		min-height: calc(var(--tap-target) + 2 * var(--space-1));
		padding-block: var(--space-1);
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		min-width: 0;
	}
	.wins {
		display: grid;
		gap: var(--space-1);
	}
	.item + .item::before {
		content: ', ';
	}
	h3 {
		margin: var(--space-5) 0 var(--space-2);
		font-size: 1rem;
		color: var(--on-surface-muted);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Two rows of two on a phone. */
	li:nth-child(5) {
		display: none;
	}
	@container (min-width: 40rem) {
		.about {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}
		ul {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
		li:nth-child(5) {
			display: block;
		}
	}
</style>
