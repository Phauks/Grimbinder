/** The table being made: its pieces, the one that is chosen, and the changes to take back. */
import type { TableAct } from '#lib/core/open-table/acts.ts';
import type { FilePiece } from '#lib/core/open-table/loaded.ts';
import { reshaped } from '#lib/core/open-table/piece-sizes.ts';
import { counted } from '#lib/core/open-table/live-parts.ts';
import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
import {
	contentsOf,
	draftOf,
	draftSize,
	EMPTY_TABLE,
	overfull,
	pictureRatio,
	shownDraft,
	withMoved,
	withPiece,
	withPutOn,
	type DraftPiece,
	type DraftTable
} from '#lib/core/open-table/table-draft.ts';
import { readContents, type TableContents } from '#lib/core/open-table/table-file.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { PictureRatios } from './picture-ratios.svelte.ts';

/** How far back Undo goes. */
const MAX_UNDO = 100;
/** Changes of one field this close together are taken back as one. */
const WRITING_MS = 1500;

/** The nav's place for what isn't a piece. */
export const DETAILS = 'details';

export class MakerTable {
	#now = $state.raw<DraftTable>(draftOf(EMPTY_TABLE));
	#before = $state.raw<readonly DraftTable[]>([]);
	#after = $state.raw<readonly DraftTable[]>([]);
	#field: string | undefined;
	#changedAt = 0;
	readonly #ratios = new PictureRatios();

	/** The chosen piece's key, or `DETAILS`. */
	chosen = $state<string>(DETAILS);
	readonly piece = $derived(this.#now.pieces.find(({ key }) => key === this.chosen));
	readonly canUndo = $derived(this.#before.length > 0);
	readonly canRedo = $derived(this.#after.length > 0);
	/** As its file holds it once read again, so one saved and not changed since is seen to be so. */
	readonly #contents = $derived.by(() => {
		const contents = contentsOf(this.#now);
		return readContents(contents) ?? contents;
	});
	contents = (): TableContents => this.#contents;

	get now(): DraftTable {
		return this.#now;
	}

	/** Puts a table on it, with nothing to take back; false when it can't be read. */
	show(content: unknown): boolean {
		const read = readContents(content);
		if (!read) return false;
		this.#now = draftOf(read);
		this.#before = this.#after = [];
		this.#field = undefined;
		this.chosen = DETAILS;
		this.#ratios.measure(read.pieces);
		return true;
	}

	/** Changes it. `field` names what is being written, so Undo takes back more than a letter. */
	change(next: DraftTable, field?: string): void {
		if (next === this.#now) return;
		if (overfull(this.#now, next)) return void toast(t('table-maker.tooMuch'));
		const at = Date.now();
		const same = field !== undefined && field === this.#field && at - this.#changedAt < WRITING_MS;
		if (!same || !this.#before.length) this.#before = [...this.#before, this.#now].slice(-MAX_UNDO);
		this.#field = field;
		this.#changedAt = at;
		this.#after = [];
		this.#now = next;
	}

	changePiece(
		key: string,
		change: Partial<DraftPiece> | ((piece: DraftPiece) => DraftPiece),
		field?: string
	): void {
		const before = this.#now.pieces.find((piece) => piece.key === key);
		const next = withPiece(this.#now, key, change);
		const after = next.pieces.find((piece) => piece.key === key);
		const shaped = before && after && this.inItsShape(before, after);
		this.change(
			shaped === after ? next : withPiece(next, key, () => shaped!),
			field && `${key} ${field}`
		);
	}

	/** A picture was picked, which `ratio` is the shape of. */
	know(file: string, ratio: number): void {
		this.#ratios.know(file, ratio);
	}

	/** The shape of what is on the front of it, where that is a picture. */
	ratioOf = ({ pile }: Pick<FilePiece, 'pile'>): number | undefined => {
		const { picture } = pile[0].front;
		return picture && pictureRatio(picture, this.#ratios.of);
	};

	/** How wide it is for its height. */
	wideness = (piece: Pick<FilePiece, 'shape' | 'size' | 'pile'>): number => {
		const { width, height } = draftSize(piece, this.#ratios.of);
		return width / height;
	};

	/** `after` in the shape of its picture, where that isn't the one it had `before`. */
	inItsShape<T extends Pick<FilePiece, 'shape' | 'size' | 'pile'>>(
		before: Pick<FilePiece, 'pile'>,
		after: T
	): T {
		const [was, is] = [before, after].map(({ pile }) => pile[0].front.picture);
		if (JSON.stringify(was) === JSON.stringify(is)) return after;
		return reshaped(after, this.#now.size, this.ratioOf(before), this.ratioOf(after));
	}

	undo(): void {
		const last = this.#before.at(-1);
		if (!last) return;
		this.#after = [this.#now, ...this.#after];
		this.#before = this.#before.slice(0, -1);
		this.#back(last);
	}

	redo(): void {
		const [next, ...rest] = this.#after;
		if (!next) return;
		this.#before = [...this.#before, this.#now];
		this.#after = rest;
		this.#back(next);
	}

	#back(table: DraftTable): void {
		this.#field = undefined;
		this.#now = table;
		if (!table.pieces.some(({ key }) => key === this.chosen)) this.chosen = DETAILS;
	}

	/** What the table draws (TableSurface), which takes a drag here as it does in a room. */
	readonly pieces: ReadonlyMap<string, ShownPiece> = $derived(
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- made afresh at each change
		new Map(
			shownDraft(this.#now, this.#ratios.of).map((piece) => [
				piece.id,
				// The chosen one can be dragged, locked in a game or not.
				piece.id === this.chosen ? { ...piece, locked: undefined } : piece
			])
		)
	);
	readonly held = {};
	readonly buttons = [];
	readonly screens = [];
	hold(): void {}
	settle(): void {}
	act(act: TableAct): boolean {
		if (act.do === 'move') {
			const { id, x, y, onto } = act;
			this.change(onto ? withPutOn(this.#now, id, onto) : withMoved(this.#now, id, x, y));
			if (onto && this.chosen === id) this.chosen = onto;
		} else if (act.do === 'count')
			this.changePiece(act.id, (piece) => ({
				...piece,
				counter: counted((piece.counter ?? 0) + act.by)
			}));
		else return false;
		return true;
	}
}
