/**
 * The picture checker's own Worker, `the-midnight-saloon-pictures` (wrangler.pictures.jsonc). It has no
 * public address and keeps nothing: the shared data Worker asks it about a picture through the
 * `PICTURES` service binding (worker/pictures/check.ts).
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import { checkPicture, type Checked } from './checker.ts';

export default class PictureChecker extends WorkerEntrypoint {
	check(bytes: ArrayBuffer): Promise<Checked | undefined> {
		return checkPicture(bytes);
	}

	/** Nothing is served over HTTP. */
	override fetch(): Response {
		return new Response('Not found', { status: 404 });
	}
}
