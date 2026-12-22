import type { PackRecording } from '#lib/core/sound/sound-pack.ts';
import { dataUrl } from '#lib/ui/screenshot.ts';

/** A picked file as a recording for a sound pack; undefined when it isn't one. */
export async function recordingOf(file: File): Promise<PackRecording | undefined> {
	if (!file.type.startsWith('audio/')) return undefined;
	const audio = await dataUrl(file).catch(() => undefined);
	return audio ? { fileName: file.name, audio } : undefined;
}
