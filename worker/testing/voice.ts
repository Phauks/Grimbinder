/** The voice Worker's maker with no container: a phrase's "recording" is its words in capitals. */
import type { PhraseRequest } from '../../src/lib/core/voice/narrator-voice.ts';
import { VoiceMaker } from '../voice/service.ts';

/** Phrases made since the test file started. */
export const made: string[] = [];

/** A phrase with this word in it fails, as when the container can't start. */
export const BROKEN = 'broken';

export class SpokenByTests extends VoiceMaker {
	protected override async speak({ text }: PhraseRequest): Promise<ArrayBuffer> {
		made.push(text);
		if (text.includes(BROKEN)) throw new Error('No container');
		await scheduler.wait(5);
		return new TextEncoder().encode(text.toUpperCase()).buffer as ArrayBuffer;
	}
}
