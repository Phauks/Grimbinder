import { WorkerEntrypoint } from 'cloudflare:workers';
import type { Checked } from '../picture-check/checker.ts';

/** Put in a picture's bytes, it makes the tests' checker hold it. */
export const HELD_MARK = 'the check holds this';

/**
 * Stands in for the picture checker's Worker: the pictures most tests send aren't real ones, which
 * the real checker holds (worker/picture-check/picture-check.test.ts tries that one).
 */
export class PictureChecker extends WorkerEntrypoint {
	check(bytes: ArrayBuffer): Checked {
		const held = new TextDecoder().decode(bytes).includes(HELD_MARK);
		const sexual = held ? 1 : 0;
		return { held, kinds: { drawing: 0, hentai: 0, neutral: 1 - sexual, porn: sexual, sexy: 0 } };
	}
}
