import type { TranscriptLine } from '#lib/core/transcribe/transcript.ts';
import type { Voice, VoiceListener, Written } from './voice-listener.ts';

/**
 * What writes a call's captions, for tests of the screens that show them: no model and no sound,
 * only the lines a test says. `vi.mock` puts it in VoiceListener's place.
 */
export class FakeListener implements Pick<VoiceListener, 'names' | 'hear' | 'stop'> {
	/** The one listening now; none while this device reads no captions. */
	static now: FakeListener | undefined;
	names = (names: string[]) => void (this.spelled = names);
	hear = async (voices: readonly Voice[]) => void (this.voices = voices);
	spelled: string[] = [];
	voices: readonly Voice[] = [];
	readonly #line: (line: Written) => void;
	/** Says whose words are on their way. */
	readonly talking: (speakers: string[]) => void;

	constructor(_: string, hooks: ConstructorParameters<typeof VoiceListener>[1]) {
		this.#line = hooks.line;
		this.talking = hooks.talking;
		FakeListener.now = this;
	}
	stop(): void {
		if (FakeListener.now === this) FakeListener.now = undefined;
	}
	say(speaker: string, text: string | undefined, at = Date.now()): void {
		const line: Omit<TranscriptLine, 'text'> = {
			id: crypto.randomUUID(),
			speaker,
			startedAt: at,
			endedAt: at,
			heardAt: at
		};
		this.#line({ ...line, text });
	}
}
