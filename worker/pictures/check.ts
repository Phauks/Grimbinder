/**
 * Whether a picture may show to others: what is known of it already, or what the checker's own
 * Worker (worker/picture-check/) says now.
 */
import type { PictureState } from '../../src/lib/core/protocol/pictures/picture-check.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import { reportBox, type ReportBoxEnv } from '../report-box.ts';
import type PictureChecker from '../picture-check/service.ts';

export type PictureEnv = ReportBoxEnv & {
	/** Missing in the local preview, where every picture is fine. */
	PICTURES?: Pick<PictureChecker, 'check'>;
};

/**
 * One that can't be read is held, as it could be anything. When the checker itself fails the
 * picture shows and nothing is kept, so it is checked the next time: people can still report it.
 */
export async function checkedState(
	env: PictureEnv,
	bytes: ArrayBuffer,
	hash?: string
): Promise<PictureState> {
	return (await judged(env, bytes, hash)) ?? 'fine';
}

/** The same, but null when the checker failed, for a place that waits for its answer. */
export async function judged(
	env: PictureEnv,
	bytes: ArrayBuffer,
	hash?: string
): Promise<PictureState | null> {
	if (!env.PICTURES) return 'fine';
	const name = hash ?? (await sha256Hex(new Uint8Array(bytes)));
	const box = reportBox(env);
	try {
		const known = await box.pictureState(name);
		if (known) return known;
		const checked = await env.PICTURES.check(bytes);
		return await box.pictureChecked(name, checked?.held === false ? 'fine' : 'held', Date.now());
	} catch (error) {
		console.error('Picture check: not checked', String(error));
		return null;
	}
}
