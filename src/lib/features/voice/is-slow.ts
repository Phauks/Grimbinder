import { YOU } from './call-faces.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** Whether the face `who` (a speaker id, or `you`) is on a slow connection. */
export function isSlow(call: VoiceCall | undefined, who: string): boolean {
	const id = who === YOU ? call?.you : who;
	return !!id && !!call?.slow.includes(id);
}
