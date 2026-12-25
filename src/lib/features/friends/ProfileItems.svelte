<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
	import { scriptGame } from '#lib/core/data/script-game.ts';
	import {
		profileGames,
		type ProfileGame,
		type ProfileScript
	} from '#lib/core/workshop/profile-games.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { libraryKey } from '#lib/features/library/library-labels.ts';
	import { fetchSharedRef } from '#lib/features/scripts/share-codes.ts';
	import { decodeSharedScript, sharedRefFromHash } from '#lib/features/scripts/share.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { workshopGame } from '#lib/features/workshop/game-item.ts';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import { categoryName } from '#lib/features/workshop/workshop-names.ts';
	import { kindIcon } from '#lib/features/workshop/workshop-text.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { scriptOpenHref } from './friend-links.ts';
	import type { PublishedScript } from '#lib/core/protocol/friends/friend-scripts-protocol.ts';

	/**
	 * What someone published, one section per game (mockups-11, Trevor 2026-12-22, option A):
	 * their Workshop items with the scripts only their profile shows. On your own profile each of
	 * those scripts can go to the Workshop.
	 */
	interface Props {
		username: string;
		scripts: readonly PublishedScript[];
		/** The signed-in account's own profile. */
		own: boolean;
		/** The page already shows something else of theirs, so nothing here needs no "None". */
		quiet?: boolean;
	}
	let { username, scripts, own, quiet = false }: Props = $props();

	/**
	 * The game a script plays, read from the script in its link. A link that names an edition or
	 * a BotC Scripts script holds none: those are Blood on the Clocktower's.
	 */
	async function gameOf(hash: string): Promise<string> {
		const ref = sharedRefFromHash(hash);
		if (ref?.kind !== 'inline') return DEFAULT_GAME;
		try {
			const json = await decodeSharedScript(ref.payload);
			const game = (Array.isArray(json) && scriptGame(json)) || DEFAULT_GAME;
			return workshopGame(game);
		} catch {
			// Damaged: it is still listed, and Open says what is wrong.
			return DEFAULT_GAME;
		}
	}

	/** The scripts with their games, once read. */
	let read = $state.raw<ProfileScript[] | undefined>();
	$effect(() => {
		const from = scripts;
		void Promise.all(
			from.map(async ({ name, hash }) => ({ name, hash, game: await gameOf(hash) }))
		).then((done) => {
			if (from === scripts) read = done;
		});
	});
	onMount(() => void workshopList.load());

	const named = (game: string) => categoryName(game, workshopList.games);
	const loaded = $derived(
		read !== undefined && (workshopList.status === 'ready' || workshopList.status === 'failed')
	);
	const games = $derived<ProfileGame[]>(
		profileGames(username, workshopList.items, read ?? [], named)
	);

	/** An official edition is nobody's to publish. */
	const publishable = (hash: string) => sharedRefFromHash(hash)?.kind !== 'edition';
	let publishing = $state.raw<(ProfileScript & { json: unknown[] }) | undefined>();
	let publishOpen = $state(false);
	let busy = $state(false);

	async function publish(script: ProfileScript) {
		const ref = sharedRefFromHash(script.hash);
		if (!ref) return;
		busy = true;
		try {
			const json: unknown = JSON.parse((await fetchSharedRef(ref)).text);
			if (!Array.isArray(json)) throw new Error(t('scripts.error.shareDamaged'));
			publishing = { ...script, json };
			publishOpen = true;
		} catch (e) {
			toast(t('workshop.publish.title', { name: script.name }), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

{#snippet lead(kind: WorkshopItem['kind'], name: string, line: string)}
	<span class="icon"><Icon name={kindIcon(kind)} /></span>
	<span class="text">
		<span class="name">{name}</span>
		<span class="line">{line}</span>
	</span>
{/snippet}

{#snippet count(icon: 'download' | 'favourite', label: string, n: number)}
	<span class="count" title={label}>
		<Icon name={icon} /><span class="visually-hidden">{label}</span>{intl.number(n)}
	</span>
{/snippet}

{#if !loaded}
	<p class="muted" role="status">{t('friends.loading')}</p>
{:else}
	{#if workshopList.status === 'failed'}
		<p class="muted" role="status">{workshopList.error}</p>
	{/if}
	<div data-testid="profile-items">
		{#each games as { game, items, scripts: only } (game)}
			<PageSection title={named(game)} collapsible count={items.length + only.length}>
				<ul>
					{#each items as item (item.id)}
						<li>
							<a class="row" href={resolve('/workshop/[id]', { id: item.id })}>
								{@render lead(item.kind, item.name, t(`workshop.kind.${item.kind}`))}
								{@render count('download', t('workshop.fact.downloads'), item.downloads)}
								{@render count('favourite', t('workshop.fact.favourites'), item.favourites)}
							</a>
						</li>
					{/each}
					{#each only as script (script.hash)}
						<li class="row">
							{@render lead('script', script.name, t('friends.profile.onlyHere'))}
							{#if own && publishable(script.hash)}
								<IconButton
									icon="publish"
									label={t('friends.profile.publish', { name: script.name })}
									disabled={busy}
									onclick={() => void publish(script)}
								/>
							{/if}
							<Button variant="quiet" href={scriptOpenHref(script.hash)}
								>{t('friends.scripts.open')}</Button
							>
						</li>
					{/each}
				</ul>
			</PageSection>
		{:else}
			{#if !quiet}<NoneState
					testid="profile-items-none"
					icon="library"
					text={t('none.items')}
				/>{/if}
		{/each}
	</div>
{/if}

{#if publishing && publishOpen}
	<PublishDialog
		bind:open={publishOpen}
		kind="script"
		itemKey={libraryKey({ json: publishing.json })}
		file={publishing.json}
		name={publishing.name}
		game={publishing.game}
	/>
{/if}

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: var(--card-border);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		color: inherit;
		text-decoration: none;
	}
	a.row:hover {
		background: var(--surface-hover);
	}
	.icon {
		display: grid;
		font-size: 1.4em;
		color: var(--heading);
	}
	.text {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.name {
		color: var(--heading);
		font-weight: var(--font-control-weight);
		overflow-wrap: anywhere;
	}
	.line,
	.muted {
		color: var(--on-surface-muted);
	}
	.line {
		font-size: 0.9em;
	}
	.muted {
		margin: 0;
	}
	.count {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		min-width: 3em;
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
