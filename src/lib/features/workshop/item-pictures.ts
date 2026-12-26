/** The logo and pictures someone gives a Workshop item, shrunk to what its page shows. */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { logoInScriptJson } from '#lib/core/data/script-logo.ts';
import { MAX_PICTURE_BYTES, picturePath } from '#lib/core/workshop/workshop-pictures.ts';
import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
import { shrinkImage } from '#lib/features/board/backgrounds.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { settlePicture } from '#lib/features/pictures/held-picture.svelte.ts';
import { dataUrlBlob } from '#lib/ui/data-url.ts';
import { dataUrl } from '#lib/ui/screenshot.ts';

/** One picture on the Publish dialog. */
export interface ChosenPicture {
	/** Where it shows from here. */
	src: string;
	/** What a publish sends: its hash when the item has it already, else its `data:` URL. */
	sent: string;
	/** The SHA-256 of its bytes, which the Workshop names it by. */
	hash: string;
	/** It came from the script's own logo link. */
	scripts?: true;
	/** It didn't pass the picture check, and an admin is looking at it. */
	asked?: true;
}

/** One others may see, now or once an admin allows it; undefined when it goes. */
async function settled(url: string): Promise<ChosenPicture | undefined> {
	const file = dataUrlBlob(url);
	const state = await settlePicture(file);
	if (state === 'gone') return undefined;
	const picture = {
		src: url,
		sent: url,
		hash: await sha256Hex(new Uint8Array(await file.arrayBuffer()))
	};
	return state === 'asked' ? { ...picture, asked: true } : picture;
}

export interface ChosenPictures {
	logo?: ChosenPicture;
	pictures: ChosenPicture[];
}

/** The longest sides tried, until the picture is small enough. */
const SIDES = { logo: [512, 384, 256], picture: [1600, 1200, 800] };

/** A picked picture, shrunk and checked, undefined when it goes (`settled`); WebP keeps a logo's see-through parts where the browser writes it. */
export async function choosePicture(
	file: Blob,
	as: keyof typeof SIDES
): Promise<ChosenPicture | undefined> {
	for (const type of ['image/webp', 'image/jpeg'] as const) {
		for (const side of SIDES[as]) {
			const small = await shrinkImage(file, side, 0.85, type);
			if (small.size > MAX_PICTURE_BYTES) continue;
			const url = await dataUrl(small);
			return settled(url);
		}
	}
	throw new Error('Image could not be read');
}

/** The pictures a published item has. */
export function picturesOf({ id, logo, pictures = [] }: WorkshopItem): ChosenPictures {
	const chosen = (hash: string) => ({ src: picturePath(id, hash), sent: hash, hash });
	return { ...(logo ? { logo: chosen(logo) } : {}), pictures: pictures.map(chosen) };
}

/** How long a script's own logo may take to load. */
const LOGO_WAIT_MS = 8000;

/**
 * The logo a script links, copied for its item; undefined when it has none or its site doesn't let
 * the app read it. No referrer, as wherever a script's logo shows (ScriptLogo).
 */
export async function scriptsLogo(file: unknown): Promise<ChosenPicture | undefined> {
	const link = logoInScriptJson(file);
	if (!link) return undefined;
	try {
		const answer = await fetchWithTimeout(link, {
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			timeoutMs: LOGO_WAIT_MS
		});
		if (!answer.ok) return undefined;
		const logo = await choosePicture(await answer.blob(), 'logo');
		return logo && { ...logo, scripts: true };
	} catch {
		return undefined;
	}
}
