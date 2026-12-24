<script lang="ts" module>
	import type { PlayerCounts } from './players-line.ts';

	/** One of the game's rules: a label and its value, whose names may open their details. */
	export interface GameInfoRow {
		key: string;
		label: string;
		value?: string;
		/** A second line under the value. */
		extra?: string;
		/** Values pressed for their own details, comma separated (a mode, each special rule). */
		links?: { id: string; name: string; label: string; onclick: () => void }[];
	}

	/** What Game info says about a game; the Storyteller's board and a player's grim each fill it. */
	export interface GameInfo {
		/** The script's name, the sheet's title, and its page on another site. */
		script?: string;
		scriptPage?: string;
		author?: string;
		version?: string;
		/** The game being played, by name (Trevor, 2026-12-17). */
		game?: string;
		storyteller?: string;
		phase?: string;
		gameTime?: string;
		/** Spectators; left out where it isn't known (a player's grim). */
		watching?: number;
		/** The join code as shown; `null` before a room opens, left out where there is none. */
		joinCode?: string | null;
		players?: PlayerCounts;
		/** The game's Fabled and Loric, who are not players (Trevor, 2026-10-20). */
		ruleCharacters?: string;
		rules: GameInfoRow[];
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { onLayerOpen } from '#lib/ui/primitives/layers.ts';
	import Popover from '#lib/ui/primitives/Popover.svelte';

	/**
	 * Game info (Trevor, 2026-10-19; laid out in one column 2026-12-24, "A: One column beside the
	 * board"): the script as its title, where the game is up to, the join code, the players by
	 * type and the rules. It opens beside the script's name, so the board stays in view, and as
	 * a sheet on a phone or from a button. The Storyteller's board (ModeMenu) and a player's
	 * grim (TownGameInfo) open the same sheet.
	 */
	interface Props {
		info: GameInfo;
		/** The script's name on the board, which opens it; without it, a sheet opened by `open`. */
		children?: Snippet;
		open?: boolean;
		/** Saves the script as a file: a button beside Close. */
		onDownload?: () => void;
		/** Opens Share, beside the join code. */
		onShare?: () => void;
		/** Opens the Storyteller's profile, from their name. */
		onStoryteller?: () => void;
		/** Opens what the numbers on tokens mean, while tokens show any. */
		onTokens?: () => void;
		/** The connection's figures, a section with its own heading; nothing in its place without. */
		connection?: Snippet;
		/** The game mode's own buttons, at the foot. */
		footer?: Snippet;
	}

	let {
		info,
		children,
		open = $bindable(false),
		onDownload,
		onShare,
		onStoryteller,
		onTokens,
		connection,
		footer
	}: Props = $props();
	let anchor = $state<HTMLElement>();
	const none = $derived(t('common.none'));
	/** Room beside the script's name for the panel; a phone has a sheet instead. */
	const roomy = new MediaQuery('min-width: 40rem', true);
	const beside = $derived(!!children && roomy.current);

	const byline = $derived(
		info.author && info.version
			? t('modes.info.byVersion', { author: info.author, version: info.version })
			: info.author
				? t('history.byAuthor', { author: info.author })
				: info.version && t('modes.info.versionLine', { version: info.version })
	);
	/** Where the game is up to: figures side by side, each in place from the start. */
	const now = $derived([
		{ key: 'phase', label: t('modes.info.phase'), value: info.phase || none },
		{ key: 'game-time', label: t('history.gameLength'), value: info.gameTime || none },
		...(info.watching === undefined
			? []
			: [{ key: 'watchers', label: t('modes.info.watchers'), value: String(info.watching) }])
	]);

	// The panel beside the name closes when a seat's sheet or another overlay opens over the
	// board (Trevor, 2026-10-19: "Game info popup should close if other item is opened like a
	// character"). The sheet is an overlay itself, so it isn't closed this way.
	$effect(() => {
		if (open && beside) return onLayerOpen(() => (open = false));
	});

	/** Closes Game info and opens what was pressed in its place. */
	const leaveFor = (action: () => void) => () => {
		open = false;
		action();
	};
</script>

{#if children}<button
		type="button"
		class="name"
		bind:this={anchor}
		aria-haspopup="dialog"
		aria-expanded={open}
		data-testid="mode-menu"
		onclick={() => (open = true)}>{@render children()}<Icon name="expand" /></button
	>{/if}

<!-- The script's name is the title; screen readers hear what the panel is first. -->
{#snippet heading()}
	{#if info.script}<span class="visually-hidden">{t('modes.info.titleBefore')}</span
		>{#if info.scriptPage}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site's page --><a
				href={info.scriptPage}
				target="_blank"
				rel="noopener noreferrer"
				data-field="script">{info.script}</a
			>{:else}<span data-field="script">{info.script}</span>{/if}{:else}{t('modes.info.title')}{/if}
{/snippet}
{#snippet download()}
	{#if onDownload}<IconButton
			icon="download"
			label={t('modes.info.download')}
			data-testid="game-info-download"
			onclick={onDownload}
		/>{/if}
{/snippet}

{#snippet sheet()}
	<div class="info" data-testid="game-info">
		<div class="about">
			{#if byline}<p data-field="byline">{byline}</p>{/if}
			{#if info.game}<p data-field="game">{info.game}</p>{/if}
			<p data-field="storyteller">
				{#if onStoryteller && info.storyteller}<button
						type="button"
						class="link"
						data-testid="info-storyteller"
						onclick={leaveFor(onStoryteller)}
						>{t('settings.storytellerLine', { name: info.storyteller })}</button
					>{:else}{t('settings.storytellerLine', { name: info.storyteller || none })}{/if}
			</p>
		</div>
		<dl class="now">
			{#each now as figure (figure.key)}<div>
					<dt>{figure.label}</dt>
					<dd data-field={figure.key}>{figure.value}</dd>
				</div>{/each}
		</dl>
		{#if info.joinCode !== undefined}<div class="join">
				<span class="label">{t('room.joinCode')}</span>
				<span class="code" data-field="join-code">{info.joinCode ?? none}</span>
				{#if onShare}<Button
						variant="quiet"
						icon="share"
						data-testid="info-join-code"
						onclick={leaveFor(onShare)}>{t('modes.info.share')}</Button
					>{/if}
			</div>{/if}
		<section data-field="players">
			<h3>
				{t('modes.info.players')}
				<CountBadge count={info.players?.total ?? none} />
			</h3>
			{#if info.players?.types.length}<ul class="types">
					{#each info.players.types as type (type.type)}<li
							data-type={type.type}
							data-type-band={type.tone}
						>
							<!-- eslint-disable-next-line grim/count-badge -- in its type's coloured box, as the setup's counts are --><b
								>{type.count}</b
							> <span>{type.name}</span>
						</li>{/each}
				</ul>{/if}
			{#if info.ruleCharacters}<p class="extra" data-field="rule-characters">
					{info.ruleCharacters}
				</p>{/if}
		</section>
		<section>
			<h3>{t('modes.info.rulesPart')}</h3>
			<dl class="rows">
				{#each info.rules as row (row.key)}
					<dt>{row.label}</dt>
					<dd data-field={row.key}>
						{#if row.links?.length}<!-- Pressed for its full details (Trevor, 2026-10-22:
							"allow clicking game mode or special rules in game info to see exact
							details"). -->{#each row.links as link, i (link.id)}{#if i > 0},
								{/if}<button
									type="button"
									class="link"
									aria-label={link.label}
									onclick={link.onclick}>{link.name}</button
								>{/each}{:else}{row.value?.trim() || none}{/if}{#if row.extra}<span class="extra"
								>{row.extra}</span
							>{/if}
					</dd>
				{/each}
			</dl>
		</section>
		{@render connection?.()}
		{#if onTokens || footer}<div class="foot">
				{@render footer?.()}
				{#if onTokens}<button
						type="button"
						class="link"
						data-testid="info-tokens"
						onclick={leaveFor(onTokens)}>{t('modes.info.tokensAction')}</button
					>{/if}
			</div>{/if}
	</div>
{/snippet}
{#if beside}
	<Popover
		bind:open
		title={t('modes.info.title')}
		{anchor}
		wide
		{heading}
		headActions={onDownload ? download : undefined}>{@render sheet()}</Popover
	>
{:else}
	<BottomSheet
		bind:open
		title={t('modes.info.title')}
		{heading}
		actions={onDownload ? download : undefined}>{@render sheet()}</BottomSheet
	>
{/if}

<style>
	/* The name keeps its size and place; only the caret is added, inside the same line. */
	.name {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.2em;
		min-width: 0;
		max-width: 100%;
		/* Text high, not a button's 44px: the corner's room is measured from its height
		   (corner-room.ts); the ::before below keeps the tap target. */
		min-height: 0;
		padding: 0;
		/* The corner title lets taps through to the board; its town name takes them. */
		pointer-events: auto;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: inherit;
		cursor: pointer;
		--icon-size: 0.9em;
	}
	/* The name is cut short as the corner title cuts it; the caret always shows. */
	.name > :global(:first-child) {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name > :global(:last-child) {
		flex: none;
	}
	/* The name and the links read as text; each has a tap target bigger than its line, without
	   moving anything. */
	.name::before,
	.link::before {
		content: '';
		position: absolute;
		inset: 50% auto auto 50%;
		min-width: max(100%, var(--tap-target));
		min-height: max(100%, var(--tap-target));
		transform: translate(-50%, -50%);
	}
	.info {
		display: grid;
		gap: var(--space-3);
	}
	.about,
	.extra,
	.label,
	dt {
		color: var(--on-surface-muted);
	}
	.info p,
	.info dl,
	.info dd,
	.info h3 {
		margin: 0;
	}
	.info h3 {
		font-size: 1.05rem;
	}
	/* Three figures at most, between two lines, the words small under each. */
	.now {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		padding-block: var(--space-2);
		border-block: var(--card-border);
	}
	.now div {
		display: flex;
		flex-direction: column-reverse;
	}
	.now dt {
		font-size: 0.8rem;
	}
	.now dd {
		font-size: 1.25rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.join {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
	}
	.code {
		flex: 1;
		font-size: 1.35rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		letter-spacing: 0.06em;
		white-space: nowrap;
	}
	section {
		display: grid;
		gap: var(--space-2);
		padding-top: var(--space-2);
		border-top: var(--card-border);
	}
	/* A box a type, in its tokens' colour as the setup's counts are; a game with many types
	   takes another line. */
	.types {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(4.5rem, 1fr));
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.types li {
		display: grid;
		justify-items: center;
		padding: var(--space-1);
		border-radius: var(--radius-sm);
		background: var(--type-band, var(--surface-raised));
		color: var(--on-type-band, inherit);
		line-height: calc(1.25 * var(--line-spacing));
		text-align: center;
	}
	.types b {
		font-size: 1.1rem;
		font-variant-numeric: tabular-nums;
	}
	.types span {
		max-width: 100%;
		overflow: hidden;
		font-size: 0.75rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rows {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--space-2) var(--space-4);
	}
	.extra {
		display: block;
		font-size: 0.9em;
	}
	.link {
		position: relative;
		/* Inline in its line like a link; the ::before above is its tap target. */
		min-height: 0;
		padding: 0;
		border: 0;
		background: none;
		color: var(--heading);
		font: inherit;
		text-align: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	.foot {
		display: grid;
		gap: var(--space-1);
		padding-top: var(--space-2);
		border-top: var(--card-border);
	}
	.foot :global(button),
	.foot :global(a) {
		justify-content: flex-start;
	}
	.foot > .link {
		justify-self: start;
		margin-block: var(--space-2);
	}
</style>
