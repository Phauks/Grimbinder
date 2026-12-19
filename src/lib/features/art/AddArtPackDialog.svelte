<script lang="ts">
	import {
		artPackText,
		MAX_ART_PACK_CHARS,
		packFromPictures,
		pictureFor,
		readArtPack,
		type ArtPack,
		type ArtPackProblem,
		type ArtSlot
	} from '#lib/core/art/art-pack.ts';
	import { shrinkImage } from '#lib/features/board/backgrounds.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AddPackDialog from '#lib/features/settings/AddPackDialog.svelte';
	import { dataUrl } from '#lib/ui/screenshot.ts';
	import { characterArt } from './art-packs.svelte.ts';

	/**
	 * Adds an art pack to this device and shows it (Trevor, 2026-12-17): a pack's file, or
	 * pictures named after characters, made into a pack here. Each picture is shrunk to a token's
	 * size and kept inside the pack, so it works offline and goes to a room whole.
	 */
	interface Props {
		open?: boolean;
		/** Called with the new pack's id once it is added. */
		onadded?: (id: string) => void;
	}

	let { open = $bindable(false), onadded }: Props = $props();

	/** Longest side of a stored picture: sharp on the largest board token. */
	const PICTURE_SIDE = 256;

	type Picture = { id: string; slot: ArtSlot; picture: string };

	/** Every picture is kept as a small WebP, vectors too (an SVG can take very long to draw). */
	async function pictureOf(file: File): Promise<Picture | undefined> {
		if (!file.type.startsWith('image/')) return undefined;
		const ids = (await loadOfficialData()).characters.map((c) => c.id);
		const match = pictureFor(file.name, ids);
		const picture =
			match &&
			(await shrinkImage(file, PICTURE_SIDE, 0.85, 'image/webp')
				.then(dataUrl)
				.catch(() => undefined));
		return match && picture ? { ...match, picture } : undefined;
	}

	function makePack(id: string, name: string, pictures: Picture[]) {
		const pack = packFromPictures(id, name, pictures);
		return artPackText(pack).length > MAX_ART_PACK_CHARS
			? { ok: false as const, problem: 'too-large' as const }
			: { ok: true as const, pack };
	}
</script>

<AddPackDialog
	bind:open
	text={{
		title: t('art.addTitle'),
		help: t('art.chooseHelp'),
		choose: t('art.choose'),
		name: t('art.name'),
		read: (pictures) => t('art.matched', { count: new Set(pictures.map((p) => p.id)).size }),
		skipped: (names) => t('art.unmatched', { names }),
		problem: (kind: ArtPackProblem | 'unreadable', where) =>
			t(`art.problem.${kind}`, { where: where ?? '' })
	}}
	testid="add-art-pack"
	filesTestid="art-pack-files"
	accept="image/*"
	maxName={60}
	noneRead="no-pictures"
	readPack={readArtPack}
	readItem={pictureOf}
	{makePack}
	add={(pack: ArtPack) => characterArt.add(pack, true)}
	{onadded}
/>
