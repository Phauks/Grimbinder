/**
 * The picture checker's own Worker, `grim-games-pictures` (wrangler.pictures.jsonc). For now it
 * only tries itself on two pictures of ours every hour, so Cloudflare's own numbers say what it
 * needs before any picture of anyone's goes through it: nothing else calls it, and it has no
 * address. Going over a Worker's memory shows there as `exceededMemory`.
 */
import { checkPicture } from './checker.ts';
import jpeg from './samples/sample.jpg';
import webp from './samples/sample.webp';

/** How many times each: about what a busy minute could bring. */
const TIMES = 10;

export default {
	async scheduled() {
		let held = 0;
		let unread = 0;
		for (let turn = 0; turn < TIMES; turn++) {
			for (const sample of [jpeg, webp]) {
				const checked = await checkPicture(sample);
				if (!checked) unread++;
				else if (checked.held) held++;
			}
		}
		console.log({ event: 'picture-check-trial', checked: TIMES * 2, held, unread });
	}
} satisfies ExportedHandler;
