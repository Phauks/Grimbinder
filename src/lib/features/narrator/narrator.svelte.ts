/**
 * Runs a night aloud for the app's narrator (Host: The app, Trevor 2026-12-17, mockup B): each
 * step's waking lines, a countdown while its players act, then its sleeping lines. Pause holds
 * the voice and the countdown; Skip moves on to the next step.
 */
import type { NarratedStep } from '#lib/core/rules/night/narration.ts';
import { phoneVoice, type LineVoice } from '#lib/ui/speech.ts';

export type NarratorPart = 'ready' | 'wake' | 'act' | 'sleep' | 'done';

export class Narrator {
	readonly steps: readonly NarratedStep[];
	index = $state(0);
	part = $state<NarratorPart>('ready');
	/** The line on screen: the one being read, or the last one read. */
	line = $state('');
	/** Seconds left to act, while `part` is `act`. */
	left = $state(0);
	paused = $state(false);
	#step = new AbortController();
	#stopped = false;
	#resume: (() => void) | undefined;

	readonly #voice: LineVoice;

	/** One voice reads the whole night, so it never changes part-way. */
	constructor(steps: readonly NarratedStep[], voice: LineVoice = phoneVoice) {
		this.steps = steps;
		this.#voice = voice;
	}

	get step(): NarratedStep | undefined {
		return this.steps[this.index];
	}

	/** Reads the night from its first step; from a tap, so the device lets it speak. */
	async start(): Promise<void> {
		for (this.index = 0; this.index < this.steps.length && !this.#stopped; this.index++) {
			this.#step = new AbortController();
			await this.#run(this.steps[this.index], this.#step.signal);
		}
		if (!this.#stopped) this.part = 'done';
	}

	async #run(step: NarratedStep, signal: AbortSignal): Promise<void> {
		this.part = 'wake';
		for (const line of step.wake) if (!(await this.#say(line, signal))) return;
		if (step.seconds > 0) {
			this.part = 'act';
			this.left = step.seconds;
			while (this.left > 0) {
				if (!(await this.#wait(1000, signal))) return;
				// A second paused part-way counts again once resumed.
				if (this.paused) continue;
				this.left--;
			}
		}
		this.part = 'sleep';
		for (const line of step.sleep) if (!(await this.#say(line, signal))) return;
	}

	/** Says a line once not paused; false when the step was skipped. */
	async #say(line: string, signal: AbortSignal): Promise<boolean> {
		await this.#unpaused();
		if (signal.aborted) return false;
		this.line = line;
		await this.#voice.speak(line, signal);
		return !signal.aborted;
	}

	/** Waits `ms`, longer while paused; false when the step was skipped. */
	async #wait(ms: number, signal: AbortSignal): Promise<boolean> {
		await this.#unpaused();
		if (signal.aborted) return false;
		await new Promise<void>((done) => {
			const timer = setTimeout(done, ms);
			signal.addEventListener('abort', () => (clearTimeout(timer), done()), { once: true });
		});
		return !signal.aborted;
	}

	#unpaused(): Promise<void> {
		return this.paused ? new Promise((resume) => (this.#resume = resume)) : Promise.resolve();
	}

	pause(): void {
		this.paused = true;
		this.#voice.hold(true);
	}

	resume(): void {
		this.paused = false;
		this.#voice.hold(false);
		this.#resume?.();
		this.#resume = undefined;
	}

	/** On to the next step. */
	skip(): void {
		if (this.paused) this.resume();
		this.#step.abort();
	}

	/** Leaving the narrator: nothing more is read. */
	stop(): void {
		this.#stopped = true;
		this.skip();
		this.#voice.hush();
	}
}
