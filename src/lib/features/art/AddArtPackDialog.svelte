<script lang="ts">
	import {
		artPackId,
		artPackText,
		MAX_ART_PACK_CHARS,
		packFromPictures,
		pictureFor,
		readArtPack,
		type ArtPackProblem,
		type ArtSlot
	} from '#lib/core/art/art-pack.ts';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import { shrinkImage } from '#lib/features/board/backgrounds.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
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
	/** A vector picture is kept as it is, up to this size. */
	const MAX_SVG_BYTES = 100_000;

	type Picture = { id: string; slot: ArtSlot; picture: string };
	let input: HTMLInputElement | undefined = $state();
	let name = $state('');
	let pictures = $state.raw<Picture[]>([]);
	let unmatched = $state.raw<string[]>([]);
	let problem = $state('');
	let busy = $state(false);

	const matched = $derived(new Set(pictures.map((p) => p.id)).size);
	const ready = $derived(pictures.length > 0 && !busy);

	$effect(() => {
		if (!open) return;
		name = '';
		pictures = [];
		unmatched = [];
		problem = '';
	});

	function problemText(kind: ArtPackProblem | 'unreadable', where?: string): string {
		return t(`art.problem.${kind}`, { where: where ?? '' });
	}

	function dataUrl(blob: Blob): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result));
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(blob);
		});
	}

	async function pictureOf(file: File): Promise<string> {
		if (file.type === 'image/svg+xml' && file.size <= MAX_SVG_BYTES) return dataUrl(file);
		return dataUrl(await shrinkImage(file, PICTURE_SIDE, 0.85, 'image/webp'));
	}

	async function addFile(file: File) {
		let json: unknown;
		try {
			json = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
		} catch {
			problem = problemText('unreadable');
			return;
		}
		const read = readArtPack(json, file.size);
		if (!read.ok) {
			problem = problemText(read.problem, read.where);
			return;
		}
		await characterArt.add(read.pack, true);
		open = false;
		onadded?.(read.pack.id);
	}

	async function picked(event: Event) {
		const files = [...((event.currentTarget as HTMLInputElement).files ?? [])];
		(event.currentTarget as HTMLInputElement).value = '';
		if (!files.length) return;
		problem = '';
		busy = true;
		try {
			const file = files.find((f) => /\.json$/i.test(f.name) || f.type === 'application/json');
			if (file) return await addFile(file);
			const ids = (await loadOfficialData()).characters.map((c) => c.id);
			const found: Picture[] = [];
			const missed: string[] = [];
			for (const f of files) {
				const match = f.type.startsWith('image/') ? pictureFor(f.name, ids) : undefined;
				const picture = match && (await pictureOf(f).catch(() => undefined));
				if (match && picture) found.push({ ...match, picture });
				else missed.push(f.name);
			}
			pictures = found;
			unmatched = missed;
			if (!found.length) problem = problemText('no-pictures');
		} finally {
			busy = false;
		}
	}

	async function save() {
		if (!ready) return;
		const shown = name.trim().replace(/\s+/g, ' ').slice(0, 60) || timestampName();
		const suffix = Math.random().toString(36).slice(2, 6);
		const pack = packFromPictures(artPackId(shown, suffix), shown, pictures);
		if (artPackText(pack).length > MAX_ART_PACK_CHARS) {
			problem = problemText('too-large');
			return;
		}
		await characterArt.add(pack, true);
		open = false;
		onadded?.(pack.id);
	}
</script>

<Dialog bind:open title={t('art.addTitle')} description={t('art.chooseHelp')}>
	<div class="add" data-testid="add-art-pack">
		<Button icon="uploadFile" disabled={busy} onclick={() => input?.click()}>
			{t('art.choose')}
		</Button>
		<input
			bind:this={input}
			type="file"
			accept=".json,application/json,image/*"
			multiple
			hidden
			onchange={picked}
			data-testid="art-pack-files"
		/>
		<TextField label={t('art.name')} bind:value={name} maxlength={60} disabled={!pictures.length} />
		<!-- Always here, so the dialog doesn't grow when pictures are read. -->
		<p class="result" aria-live="polite">
			{#if problem}<span class="problem">{problem}</span>
			{:else if pictures.length}{t('art.matched', { count: matched })}{:else}&nbsp;{/if}
		</p>
		<p class="result muted">
			{#if unmatched.length}{t('art.unmatched', { names: unmatched.join(', ') })}{:else}&nbsp;{/if}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={save} disabled={!ready} />
	{/snippet}
</Dialog>

<style>
	.add {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
	}
	.add :global(label),
	.add :global(input:not([hidden])) {
		justify-self: stretch;
	}
	.result {
		margin: 0;
		min-height: 1.4em;
	}
	.problem {
		color: var(--evil-text);
	}
	.muted {
		color: var(--on-surface-muted);
		overflow-wrap: anywhere;
	}
</style>
