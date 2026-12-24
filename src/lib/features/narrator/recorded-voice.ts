/**
 * Reads a line from Bella's recordings (night-lines.ts), with the pauses between its phrases
 * (the game's cadence). A line is put together as one sound, so Pause can hold it anywhere, a silence
 * included, and Resume goes on from there.
 */
import { phrasesOf, type Cadence } from '#lib/core/voice/narrator-voice.ts';
import { audio, claimSpeaker } from '#lib/features/sound/sound.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { phraseSound } from './night-lines.ts';
import { phoneVoice, type LineVoice } from '#lib/ui/speech.ts';

/** The line being read. */
interface Reading {
	play(): void;
	hold(): void;
	finish(): void;
}
let reading: Reading | undefined;

/** A line's phrases and pauses as one sound; none when a phrase is missing. */
function lineSound(
	context: BaseAudioContext,
	line: string,
	cadence: Cadence | undefined
): AudioBuffer | undefined {
	const parts = phrasesOf(line, cadence).map(({ text, pause }) => ({
		sound: phraseSound(text),
		pause
	}));
	const rate = context.sampleRate;
	const length = parts.reduce(
		(sum, { sound, pause }) => sum + (sound?.length ?? 0) + Math.round(pause * rate),
		0
	);
	if (length === 0) return undefined;
	const whole = context.createBuffer(1, length, rate);
	let at = 0;
	for (const { sound, pause } of parts) {
		if (!sound) return undefined;
		whole.copyToChannel(sound.getChannelData(0), 0, at);
		at += sound.length + Math.round(pause * rate);
	}
	return whole;
}

function speak(line: string, signal: AbortSignal, cadence: Cadence | undefined): Promise<void> {
	const context = audio();
	const sound = context && lineSound(context, line, cadence);
	if (!context || !sound) return phoneVoice.speak(line, signal);
	return new Promise((done) => {
		if (signal.aborted) return done();
		const gain = context.createGain();
		gain.gain.value = preferences.current.soundVolume;
		gain.connect(context.destination);
		let source: AudioBufferSourceNode | undefined;
		let startedAt = 0;
		/** Seconds of the line already heard, when held. */
		let heard = 0;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const silence = () => {
			clearTimeout(timer);
			if (!source) return;
			source.onended = null;
			source.stop();
			source.disconnect();
			source = undefined;
		};
		const mine: Reading = {
			play() {
				if (source) return;
				claimSpeaker();
				// A phone call or another app may have stopped the page's sound.
				if (context.state !== 'running') void context.resume().catch(() => {});
				source = context.createBufferSource();
				source.buffer = sound;
				source.connect(gain);
				source.onended = mine.finish;
				startedAt = context.currentTime;
				source.start(0, heard);
				// The night goes on even if the device never says the sound ended.
				timer = setTimeout(mine.finish, (sound.duration - heard) * 1000 + 3000);
			},
			hold() {
				if (!source) return;
				heard = Math.min(sound.duration, heard + context.currentTime - startedAt);
				silence();
			},
			finish() {
				silence();
				gain.disconnect();
				signal.removeEventListener('abort', mine.finish);
				if (reading === mine) reading = undefined;
				done();
			}
		};
		reading?.finish();
		reading = mine;
		signal.addEventListener('abort', mine.finish);
		mine.play();
	});
}

/** Bella, from the recordings, pausing as the game says. */
export const recordedVoice = (cadence?: Cadence): LineVoice => ({
	speak: (line, signal) => speak(line, signal, cadence),
	hold(held) {
		if (held) reading?.hold();
		else reading?.play();
		phoneVoice.hold(held);
	},
	hush() {
		reading?.finish();
		phoneVoice.hush();
	}
});
