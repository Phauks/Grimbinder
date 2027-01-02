import type { OwnPiece, ShownPiece } from '#lib/core/open-table/pieces.ts';
import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { pieceName } from './piece-words.ts';

/** Reports a picture somebody brought to this room's table. */
export function reportPicture(code: string | undefined, piece: ShownPiece | OwnPiece): void {
	const { picture } = piece.face;
	if (!code || !picture) return;
	reportDialog.show({
		kind: 'removal',
		title: t('open-table.reportTitle', { name: pieceName(piece) }),
		// The picture itself, for as long as the table is there.
		details: [
			t('reports.about.room', { code }),
			location.origin + roomTablePicturePath(code, picture.file)
		].join('\n'),
		about: { kind: 'game', id: code }
	});
}
