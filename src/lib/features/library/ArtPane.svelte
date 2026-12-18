<script lang="ts">
	import { artFor, artPackText, type ArtPack } from '#lib/core/art/art-pack.ts';
	import type { CharacterName, GameData } from '#lib/core/data/index.ts';
	import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import TokenFace from '#lib/ui/token/TokenFace.svelte';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';
	import { artKey } from './library-items.ts';

	/**
	 * A character art pack in the Library's pane (Trevor, 2026-12-17): its author and about, each
	 * character's picture as a token, and Download, Publish to the Workshop (2026-12-18) and
	 * Delete. Settings' Character art chooses it.
	 */
	interface Props {
		open?: boolean;
		pack: ArtPack;
		data: GameData | undefined;
		inline: boolean;
	}

	let { open = $bindable(false), pack, data, inline }: Props = $props();
	let deleting = $state(false);
	let publishing = $state(false);

	/**
	 * Each character it pictures, by name where the app knows the character, else by the id the
	 * pack gives (written on the token, as the board writes names).
	 */
	const pictured = $derived(
		Object.keys(pack.pictures)
			.map((id) => ({
				id,
				name: (data?.byId.get(id)?.name ?? id) as CharacterName,
				src: artFor(pack, id, undefined)
			}))
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	const NO_LEAVES = { firstNight: false, otherNight: false, reminders: 0 };
</script>

<ItemPane bind:open title={pack.name} {inline}>
	{#snippet headActions()}
		<IconButton
			icon="download"
			label={t('library.download')}
			onclick={() => downloadFile(fileNameFor(pack.name, pack.id), artPackText(pack))}
		/>
		<IconButton
			icon="publish"
			label={t('workshop.publish.button')}
			onclick={() => (publishing = true)}
		/>
		<DeleteButton label={t('art.delete', { name: pack.name })} onclick={() => (deleting = true)} />
	{/snippet}
	<div class="art" data-testid="library-art">
		<dl>
			{#if pack.author}
				<dt>{t('art.author')}</dt>
				<dd>{pack.author}</dd>
			{/if}
			<LabelRows itemKey={artKey(pack.id)} />
		</dl>
		{#if pack.about}<p class="about">{pack.about}</p>{/if}
		<ul class="pictures" aria-label={t('art.pictures')}>
			{#each pictured as p (p.id)}
				<li>
					<!-- eslint-disable-next-line grim/names-as-badges -- the pack's own picture, named on it -->
					<TokenFace src={p.src} label={p.name} name={p.name} leaves={NO_LEAVES} size={72} />
				</li>
			{/each}
		</ul>
	</div>
</ItemPane>

{#if publishing}
	<!-- Its pictures are named by Blood on the Clocktower's character ids, as Settings uses them. -->
	<PublishDialog
		bind:open={publishing}
		kind="art-pack"
		itemKey={artKey(pack.id)}
		file={pack}
		name={pack.name}
		about={pack.about}
		game="botc"
	/>
{/if}

<ConfirmDialog
	bind:open={deleting}
	title={t('art.deleteConfirm', { name: pack.name })}
	danger
	onConfirm={() => {
		void characterArt.remove(pack.id);
		open = false;
	}}
/>

<style>
	.art {
		display: grid;
		gap: var(--space-4);
	}
	.about {
		margin: 0;
		white-space: pre-line;
	}
	.pictures {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
	dd {
		margin: 0;
	}
</style>
