<script lang="ts">
	import { artFor, artPackText, type ArtPack } from '#lib/core/art/art-pack.ts';
	import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
	import type { CharacterName, GameData } from '#lib/core/data/index.ts';
	import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import TokenFace from '#lib/ui/token/TokenFace.svelte';
	import FilePane from './FilePane.svelte';
	import { artKey } from './library-items.ts';

	/**
	 * A character art pack in the Library's pane (Trevor, 2026-12-17): its author and about, each
	 * character's picture as a token, and Download, Publish to the Workshop (2026-12-18) and
	 * Delete. Use puts it on this device's characters, as Settings' Character art does.
	 */
	interface Props {
		open?: boolean;
		pack: ArtPack;
		data: GameData | undefined;
		inline: boolean;
	}

	let { open = $bindable(false), pack, data, inline }: Props = $props();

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
	const NO_MARKS = { firstNight: false, otherNight: false };
</script>

<!-- Its pictures are named by the main game's character ids, as Settings uses them. -->
<FilePane
	bind:open
	{inline}
	file={pack}
	itemKey={artKey(pack.id)}
	testid="library-art"
	authorLabel={t('art.author')}
	text={() => artPackText(pack)}
	main={{
		value: 'use',
		label: t('library.useArt'),
		icon: 'appearance',
		onSelect: () => {
			characterArt.choose(`pack:${pack.id}`);
			toast(t('library.usedArt'));
		}
	}}
	publish={{ kind: 'art-pack', file: pack, game: FIRST_GAME.item }}
	remove={{
		confirm: t('art.deleteConfirm', { name: pack.name }),
		onConfirm: () => void characterArt.remove(pack.id)
	}}
>
	<ul class="pictures" aria-label={t('art.pictures')}>
		{#each pictured as p (p.id)}
			<li>
				<!-- eslint-disable-next-line grim/names-as-badges -- the pack's own picture, named on it -->
				<TokenFace src={p.src} label={p.name} name={p.name} marks={NO_MARKS} size={72} />
			</li>
		{/each}
	</ul>
</FilePane>

<style>
	.pictures {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
