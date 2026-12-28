/**
 * Which faces of the voice channel's call are on the screen now: on the group's page, in its
 * window, or beside an editor. The call goes on on every page, so a camera that none of them
 * shows isn't sent here: video is most of what a call costs.
 */
import { untrack } from 'svelte';

class FacesShown {
	/** How many places show each speaker's face. */
	#faces = $state.raw<Readonly<Record<string, number>>>({});
	/** How many places would show a shared screen. */
	#stages = $state(0);
	/** One attachment for each speaker, so a face drawn again isn't watched anew. */
	readonly #watches = new Map<string, (node: HTMLElement) => () => void>();

	has(speaker: string): boolean {
		return (this.#faces[speaker] ?? 0) > 0;
	}
	/** A shared screen has a place to show. */
	get stage(): boolean {
		return this.#stages > 0;
	}

	/** Untracked: a face or a page that counts itself doesn't follow the count. */
	#count(speaker: string, by: 1 | -1): void {
		const faces = untrack(() => this.#faces);
		this.#faces = { ...faces, [speaker]: (faces[speaker] ?? 0) + by };
	}
	#stage(by: 1 | -1): void {
		this.#stages = untrack(() => this.#stages) + by;
	}

	/** Attached to a face: shown while it is in view. */
	face(speaker: string): (node: HTMLElement) => () => void {
		const made = this.#watches.get(speaker) ?? this.#watch(speaker);
		this.#watches.set(speaker, made);
		return made;
	}

	#watch = (speaker: string) => (node: HTMLElement) => {
		let on = false;
		const show = (now: boolean) => {
			if (now !== on) this.#count(speaker, now ? 1 : -1);
			on = now;
		};
		const observer = new IntersectionObserver((entries) => show(entries.at(-1)!.isIntersecting));
		observer.observe(node);
		return () => {
			observer.disconnect();
			show(false);
		};
	};

	/** Held while a place that shows a shared screen is open. */
	showStage(): () => void {
		this.#stage(1);
		return () => this.#stage(-1);
	}
}

export const facesShown = new FacesShown();
