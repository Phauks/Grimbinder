/** Grim-Games' own lint rules, as an ESLint plugin (`grim/...`). */
import { caretSection } from './caret-section.js';
import { characterDisplay } from './character-display.js';
import { clearableField } from './clearable-field.js';
import { closeButton } from './close-button.js';
import { confirmDialog } from './confirm-dialog.js';
import { countBadge } from './count-badge.js';
import { deleteButton } from './delete-button.js';
import { dropdownChoice } from './dropdown-choice.js';
import { fullMonths } from './full-months.js';
import { iconMeaning } from './icon-meaning.js';
import { modalActions } from './modal-actions.js';
import { noneState } from './none-state.js';
import { namesAsBadges } from './names-as-badges.js';
import { passwordField } from './password-field.js';
import { rulesFor } from './rules-for.js';
import { scriptName } from './script-name.js';
import { sharePanel } from './share-panel.js';
import { textField } from './text-field.js';

export default {
	rules: {
		'names-as-badges': namesAsBadges,
		'confirm-dialog': confirmDialog,
		'clearable-field': clearableField,
		'delete-button': deleteButton,
		'close-button': closeButton,
		'modal-actions': modalActions,
		'dropdown-choice': dropdownChoice,
		'text-field': textField,
		'password-field': passwordField,
		'full-months': fullMonths,
		'icon-meaning': iconMeaning,
		'share-panel': sharePanel,
		'caret-section': caretSection,
		'count-badge': countBadge,
		'none-state': noneState,
		'character-display': characterDisplay,
		'script-name': scriptName,
		'rules-for': rulesFor
	}
};
