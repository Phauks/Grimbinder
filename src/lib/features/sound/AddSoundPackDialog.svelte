<script lang="ts">
	import { artPackId } from '#lib/core/art/art-pack.ts';
	import {
		MAX_SOUND_PACK_CHARS,
		MAX_SOUND_PACK_NAME,
		packFromRecordings,
		readSoundPack,
		soundPackText,
		type SoundPackProblem
	} from '#lib/core/sound/sound-pack.ts';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { soundPacks } from './sound-packs.svelte.ts';

	/**
	 * Adds a sound pack to this device (Trevor, 2026-12-18: "Make sounds its own workshop item"):
	 * a pack's file, or recordings picked here and made into a pack, each named after its file
	 * and put on the moment its name says (`dusk-bell.ogg` for Dusk). Each recording is kept
	 * inside the pack, so it plays offline and goes to the Workshop whole.
	 */
	interface Props {
		open?: boolean;
	}

	let { open = $bindable(false) }: Props = $props();

	type Recording = { fileName: string; audio: string };
	let input: HTMLInputElement | undefined = $state();
	let name = $state('');
	let recordings = $state.raw<Recording[]>([]);
	let skipped = $state.raw<string[]>([]);
	let problem = $state('');
	let busy = $state(false);

	const ready = $derived(recordings.length > 0 && !busy);

	$effect(() => {
		if (!open) return;
		name = '';
		recordings = [];
		skipped = [];
		problem = '';
	});

	function problemText(kind: SoundPackProblem | 'unreadable', where?: string): string {
		return t(`settings.soundPack.problem.${kind}`, { where: where ?? '' });
	}

	function dataUrl(blob: Blob): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result));
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(blob);
		});
	}

	async function addFile(file: File) {
		let json: unknown;
		try {
			json = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
		} catch {
			problem = problemText('unreadable');
			return;
		}
		const read = readSoundPack(json, file.size);
		if (!read.ok) {
			problem = problemText(read.problem, read.where);
			return;
		}
		await soundPacks.add(read.pack);
		open = false;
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
			const found: Recording[] = [];
			const missed: string[] = [];
			for (const f of files) {
				const audio = f.type.startsWith('audio/')
					? await dataUrl(f).catch(() => undefined)
					: undefined;
				if (audio) found.push({ fileName: f.name, audio });
				else missed.push(f.name);
			}
			recordings = found;
			skipped = missed;
			if (!found.length) problem = problemText('no-sounds');
		} finally {
			busy = false;
		}
	}

	async function save() {
		if (!ready) return;
		const shown = name.trim().replace(/\s+/g, ' ').slice(0, MAX_SOUND_PACK_NAME) || timestampName();
		const suffix = Math.random().toString(36).slice(2, 6);
		const pack = packFromRecordings(artPackId(shown, suffix), shown, recordings);
		const read = readSoundPack(pack, soundPackText(pack).length);
		if (!read.ok) {
			problem = problemText(read.problem, read.where);
			return;
		}
		if (soundPackText(pack).length > MAX_SOUND_PACK_CHARS) {
			problem = problemText('too-large');
			return;
		}
		await soundPacks.add(read.pack);
		open = false;
	}
</script>

<Dialog
	bind:open
	title={t('settings.soundPack.addTitle')}
	description={t('settings.soundPack.chooseHelp')}
>
	<div class="add" data-testid="add-sound-pack">
		<Button icon="uploadFile" disabled={busy} onclick={() => input?.click()}>
			{t('settings.soundPack.choose')}
		</Button>
		<input
			bind:this={input}
			type="file"
			accept=".json,application/json,audio/*"
			multiple
			hidden
			onchange={picked}
			data-testid="sound-pack-files"
		/>
		<TextField
			label={t('settings.soundPack.name')}
			bind:value={name}
			maxlength={MAX_SOUND_PACK_NAME}
			disabled={!recordings.length}
		/>
		<!-- Always here, so the dialog doesn't grow when recordings are read. -->
		<p class="result" aria-live="polite">
			{#if problem}<span class="problem">{problem}</span>
			{:else if recordings.length}{t('settings.soundPack.read', {
					count: recordings.length
				})}{:else}&nbsp;{/if}
		</p>
		<p class="result muted">
			{#if skipped.length}{t('settings.soundPack.skipped', {
					names: skipped.join(', ')
				})}{:else}&nbsp;{/if}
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
