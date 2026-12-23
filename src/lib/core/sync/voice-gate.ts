/**
 * Microphone sensitivity (Trevor, 2026-12-23: "allow setting microphone sensitivity"): how loud
 * sound must be before a call sends it, set by hand or following the noise around the person.
 *
 * Levels run from 0 to 1 as the level bar shows them, on a square-root scale so talking fills the
 * bar. At 0 everything is sent.
 */

/** Samples a second of a voice, as calls send it and as noise removal's model hears it. */
export const VOICE_RATE = 48_000;

/** Loudness, as the root mean square of the sound, on the level bar. */
export const levelOf = (loudness: number): number => Math.min(1, Math.sqrt(loudness * 5));

/** What the person set. */
export interface GateSetting {
	/** The level sound must pass, while `auto` is off. */
	level: number;
	/** Follows the noise around them. */
	auto: boolean;
}

/** Whether anything can be held back at all. */
export const holdsBack = ({ level, auto }: GateSetting): boolean => auto || level > 0;

/** How fast the loudness it goes by follows the sound, in seconds. */
const SMOOTH = 0.01;
/** Stays open this long after the last loud moment, so the ends of words and short gaps stay. */
const HOLD = 0.35;
/**
 * Automatic goes by the quietest it has lately been. That drops as fast as the sound does, and
 * climbs slowly, so a sentence doesn't count as noise while a fan soon does.
 */
const FLOOR_DOWN = 0.1;
const FLOOR_DOUBLES = 2.5;
/** How long it listens before it knows how noisy the place is. */
const FLOOR_START = 0.1;
/** How far above the noise a voice is. */
const ABOVE_NOISE = 2.5;
/** Automatic stays between these, so a quiet room never cuts a whisper nor a loud one a voice. */
const AUTO_LEAST = 0.004;
const AUTO_MOST = 0.04;

/** Hears how loud it is, moment by moment, and says whether that is sent. */
export class VoiceGate {
	setting: GateSetting;
	#power = 0;
	#floor: number | undefined;
	#heard = 0;
	#left = 0;

	constructor(setting: GateSetting) {
		this.setting = setting;
	}

	/** The next `seconds` of sound, by its mean square; whether it is sent. */
	hear(meanSquare: number, seconds: number): boolean {
		this.#power += (meanSquare - this.#power) * (1 - Math.exp(-seconds / SMOOTH));
		this.#heard += seconds;
		const loudness = Math.sqrt(this.#power);
		if (this.#floor !== undefined)
			this.#floor =
				loudness < this.#floor
					? this.#floor + (loudness - this.#floor) * (1 - Math.exp(-seconds / FLOOR_DOWN))
					: Math.min(loudness, Math.max(this.#floor, 1e-5) * 2 ** (seconds / FLOOR_DOUBLES));
		else if (this.#heard >= FLOOR_START) this.#floor = loudness;
		this.#left = levelOf(loudness) >= this.edge ? HOLD : this.#left - seconds;
		return this.#left > 0;
	}

	/** The level sound must pass now. */
	get edge(): number {
		if (!this.setting.auto) return this.setting.level;
		const wanted = (this.#floor ?? 0) * ABOVE_NOISE;
		return levelOf(Math.min(AUTO_MOST, Math.max(AUTO_LEAST, wanted)));
	}

	/** The level heard now. */
	get level(): number {
		return levelOf(Math.sqrt(this.#power));
	}
}

/**
 * How far behind the sound is sent, so the start of the word that opens the gate is sent with it.
 */
const BEHIND = 0.02;
/** How long opening and closing take, so neither clicks. */
const OPENS = 0.008;
const CLOSES = 0.08;

/** A voice with what is too quiet left out, block by block. */
export class GatedVoice {
	readonly gate: VoiceGate;
	readonly #rate: number;
	readonly #waiting: Float32Array;
	#at = 0;
	#gain = 0;

	constructor(rate: number, setting: GateSetting) {
		this.gate = new VoiceGate(setting);
		this.#rate = rate;
		this.#waiting = new Float32Array(Math.round(rate * BEHIND));
	}

	/** Takes the next block and fills `out`, as long, with what is sent. */
	pass(block: Float32Array, out: Float32Array): void {
		let sum = 0;
		for (const sample of block) sum += sample * sample;
		const open = block.length
			? this.gate.hear(sum / block.length, block.length / this.#rate)
			: false;
		const step = open ? 1 / (OPENS * this.#rate) : -1 / (CLOSES * this.#rate);
		for (let i = 0; i < block.length; i++) {
			this.#gain = Math.min(1, Math.max(0, this.#gain + step));
			out[i] = this.#waiting[this.#at] * this.#gain;
			this.#waiting[this.#at] = block[i];
			this.#at = (this.#at + 1) % this.#waiting.length;
		}
	}
}
