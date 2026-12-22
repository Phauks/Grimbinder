/** Silence as a WAV file, a tenth of a second or as long as asked: what it is doesn't matter. */
export function silence(seconds = 0.1): Buffer {
	const rate = 8000;
	const samples = Math.round(rate * seconds);
	const wav = Buffer.alloc(44 + samples);
	wav.write('RIFF', 0);
	wav.writeUInt32LE(36 + samples, 4);
	wav.write('WAVE', 8);
	wav.write('fmt ', 12);
	wav.writeUInt32LE(16, 16);
	wav.writeUInt16LE(1, 20); // PCM
	wav.writeUInt16LE(1, 22); // mono
	wav.writeUInt32LE(rate, 24);
	wav.writeUInt32LE(rate, 28);
	wav.writeUInt16LE(1, 32);
	wav.writeUInt16LE(8, 34);
	wav.write('data', 36);
	wav.writeUInt32LE(samples, 40);
	wav.fill(128, 44);
	return wav;
}

/** That silence as a picked file, for a sound pack made from recordings. */
export const recording = (name: string, seconds?: number) => ({
	name,
	mimeType: 'audio/wav',
	buffer: silence(seconds)
});
