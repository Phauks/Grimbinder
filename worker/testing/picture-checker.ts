import { WorkerEntrypoint } from 'cloudflare:workers';
import type { Checked } from '../picture-check/checker.ts';

/** Put in a picture's bytes, it makes the tests' checker hold it. */
export const HELD_MARK = 'the check holds this';
/** And this one makes it fail, as when it can't be reached. */
export const FAIL_MARK = 'the check fails here';

/**
 * Stands in for the picture checker's Worker: the pictures most tests send aren't real ones, which
 * the real checker holds (worker/picture-check/picture-check.test.ts tries that one).
 */
export class PictureChecker extends WorkerEntrypoint {
	check(bytes: ArrayBuffer): Checked {
		const text = new TextDecoder().decode(bytes);
		if (text.includes(FAIL_MARK)) throw new Error('The checker is down');
		const held = text.includes(HELD_MARK);
		const sexual = held ? 1 : 0;
		return { held, kinds: { drawing: 0, hentai: 0, neutral: 1 - sexual, porn: sexual, sexy: 0 } };
	}
}
