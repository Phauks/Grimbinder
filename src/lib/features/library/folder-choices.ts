import { t } from '#lib/i18n/locale.svelte.ts';
import { folderPath, folderTree, type LibraryLabels } from './library-labels.ts';

/** No folder, as a Select value (an empty value would read as nothing chosen). */
export const NO_FOLDER = 'none';

/** Home and every folder, by its whole path, as a drop-down's choices. */
export const folderChoices = (labels: LibraryLabels) => [
	{ value: NO_FOLDER, label: t('library.home') },
	...folderTree(labels).map(({ folder }) => ({
		value: folder.id,
		label: folderPath(labels, folder.id)
			.map((f) => f.name)
			.join(' / ')
	}))
];
