<script lang="ts">
	import {
		MAX_SOUND_PACK_CHARS,
		MAX_SOUND_PACK_NAME,
		packFromRecordings,
		readSoundPack,
		soundPackText,
		type SoundPack,
		type SoundPackProblem
	} from '#lib/core/sound/sound-pack.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AddPackDialog from '#lib/features/settings/AddPackDialog.svelte';
	import { dataUrl } from '#lib/ui/screenshot.ts';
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

	async function recordingOf(file: File): Promise<Recording | undefined> {
		if (!file.type.startsWith('audio/')) return undefined;
		const audio = await dataUrl(file).catch(() => undefined);
		return audio ? { fileName: file.name, audio } : undefined;
	}

	function makePack(id: string, name: string, recordings: Recording[]) {
		const pack = packFromRecordings(id, name, recordings);
		const read = readSoundPack(pack, soundPackText(pack).length);
		if (read.ok && soundPackText(pack).length > MAX_SOUND_PACK_CHARS)
			return { ok: false as const, problem: 'too-large' as const };
		return read;
	}
</script>

<AddPackDialog
	bind:open
	text={{
		title: t('settings.soundPack.addTitle'),
		help: t('settings.soundPack.chooseHelp'),
		choose: t('settings.soundPack.choose'),
		name: t('settings.soundPack.name'),
		read: (recordings) => t('settings.soundPack.read', { count: recordings.length }),
		skipped: (names) => t('settings.soundPack.skipped', { names }),
		problem: (kind: SoundPackProblem | 'unreadable', where) =>
			t(`settings.soundPack.problem.${kind}`, { where: where ?? '' })
	}}
	testid="add-sound-pack"
	filesTestid="sound-pack-files"
	accept="audio/*"
	maxName={MAX_SOUND_PACK_NAME}
	noneRead="no-sounds"
	readPack={readSoundPack}
	readItem={recordingOf}
	{makePack}
	add={(pack: SoundPack) => soundPacks.add(pack)}
/>
