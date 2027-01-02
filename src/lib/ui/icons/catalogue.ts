/**
 * Icon slots (04-architecture.md §9, 06-visuals-and-ui-kit.md §5).
 *
 * Features ask for a concept (`<Icon name="dead" />`), never an icon id. A slot resolves to
 * an Iconify id through: user override -> theme map -> catalogue default, and the chosen
 * icon set (a Phosphor weight) is applied last. Only the icons listed here (defaults and
 * curated alternatives, in every offered weight) are compiled into the bundle, so the
 * pickers in Settings work offline. After editing this file run `npm run icons`.
 */

export interface IconSlotInfo {
	label: string;
	/** Iconify ids offered for this slot; the first is the default. */
	choices: readonly [string, ...string[]];
	/** Few screens draw it: its icon loads the first time one does, not with every screen. */
	later?: true;
}

export const ICON_SLOTS = {
	alive: { label: 'Alive', choices: ['ph:heartbeat', 'ph:heart'] },
	dead: { label: 'Dead', choices: ['ph:skull', 'ph:cross', 'ph:x-circle'] },
	ghostVote: { label: 'Ghost vote', choices: ['ph:ghost', 'ph:hand-pointing'] },
	poisoned: { label: 'Poisoned', choices: ['ph:flask', 'ph:drop'] },
	drunk: { label: 'Drunk', choices: ['ph:beer-stein', 'ph:wine', 'ph:beer-bottle'] },
	protected: { label: 'Protected', choices: ['ph:shield', 'ph:shield-check', 'ph:shield-star'] },
	night: { label: 'Night', choices: ['ph:moon-stars', 'ph:moon'] },
	day: { label: 'Day', choices: ['ph:sun', 'ph:sun-horizon'] },
	/**
	 * The script and night order sheets' background colour, beside Print and Share: a paint
	 * bucket, drawn like the icon buttons next to it (Trevor, 2026-10-26).
	 */
	sheetBackground: {
		label: 'Sheet background',
		choices: ['ph:paint-bucket', 'ph:palette']
	},
	vote: { label: 'Vote', choices: ['ph:hand-palm', 'ph:hand-fist'] },
	/** Players needed to exile a Traveller (Trevor, 2026-10-28). */
	exile: { label: 'Exile', choices: ['ph:door', 'ph:sign-out'] },
	nominator: { label: 'Has nominated', choices: ['ph:hand-pointing', 'ph:megaphone'] },
	nominated: { label: 'Was nominated', choices: ['ph:gavel', 'ph:scales'] },
	demon: { label: 'Masked face', choices: ['ph:mask-sad', 'ph:smiley-angry', 'ph:fire'] },
	bag: { label: 'Bag', choices: ['ph:handbag', 'ph:tote', 'ph:bag-simple'] },
	reminder: { label: 'Reminder', choices: ['ph:push-pin', 'ph:bookmark-simple', 'ph:tag'] },
	players: { label: 'Players', choices: ['ph:users-three', 'ph:users'] },
	script: { label: 'Script', choices: ['ph:scroll', 'ph:book-open'] },
	buildScript: { label: 'Script builder', choices: ['ph:hammer', 'ph:wrench'] },
	buildCharacter: { label: 'Character builder', choices: ['ph:user-gear', 'ph:user-plus'] },
	buildMode: { label: 'Game designer', choices: ['ph:puzzle-piece', 'ph:sliders-horizontal'] },
	/** A special rule someone added, in the Library (a game mode uses buildMode, as a character does buildCharacter). */
	specialRule: { label: 'Special rule', choices: ['ph:stamp', 'ph:seal-check'] },
	installApp: { label: 'Install app', choices: ['ph:device-mobile', 'ph:download-simple'] },
	download: { label: 'Download', choices: ['ph:download-simple', 'ph:file-arrow-down'] },
	open: { label: 'Open', choices: ['ph:folder-open', 'ph:folder'] },
	notes: { label: 'Notes', choices: ['ph:note-pencil', 'ph:notepad', 'ph:feather'] },
	/** The Storyteller's pane of Day, Night, Notes and Players, on a phone (Trevor, 2026-11-16): a
	 *  clipboard, as the pane doesn't come from a sidebar there (Trevor, 2026-11-19, "C Clipboard"). */
	gamePane: { label: 'Game pane', choices: ['ph:clipboard-text', 'ph:notebook'] },
	undo: { label: 'Undo', choices: ['ph:arrow-counter-clockwise', 'ph:arrow-u-up-left'] },
	refresh: { label: 'Refresh', choices: ['ph:arrow-clockwise'] },
	redo: { label: 'Redo', choices: ['ph:arrow-clockwise', 'ph:arrow-u-up-right'] },
	reset: {
		label: 'Reset to default',
		choices: ['ph:arrow-counter-clockwise']
	},
	add: { label: 'Add', choices: ['ph:plus', 'ph:plus-circle'] },
	minus: { label: 'Minus', choices: ['ph:minus', 'ph:minus-circle'] },
	resume: { label: 'Resume game', choices: ['ph:play-circle', 'ph:play'] },
	/** The day timer (Trevor, 2026-10-17). */
	timerStart: { label: 'Start timer', choices: ['ph:play', 'ph:play-circle'] },
	timerPause: { label: 'Pause timer', choices: ['ph:pause', 'ph:pause-circle'] },
	timer: { label: 'Timer', choices: ['ph:timer', 'ph:hourglass'] },
	sound: { label: 'Sound', choices: ['ph:speaker-high', 'ph:bell'] },
	/** Someone in the call muted on this device alone (Trevor, 2026-12-22). */
	soundOff: { label: 'Muted for me', choices: ['ph:speaker-slash'] },
	/** Call moderation (online play, Trevor 2026-12-17): the Storyteller's switches and a camera report. */
	micOff: { label: 'Muted', choices: ['ph:microphone-slash'] },
	cameraOff: { label: 'Camera off', choices: ['ph:video-camera-slash'] },
	/** Broadcasting a game: Settings' Streaming (plan M175). */
	stream: { label: 'Stream', choices: ['ph:broadcast'] },
	/** What was said in the call, as text (Trevor, 2026-12-23). */
	transcript: { label: 'Transcript', choices: ['ph:closed-captioning', 'ph:subtitles'] },
	/** Opens the room's call where it is held elsewhere, on Discord (Trevor, 2026-12-22). */
	callOpen: { label: 'Open the call', choices: ['ph:phone-call', 'ph:phone'] },
	callLeave: { label: 'Leave the call', choices: ['ph:phone-x', 'ph:sign-out'] },
	callRemove: { label: 'Out of the call', choices: ['ph:phone-x', 'ph:user-minus'] },
	reportCamera: { label: 'Report camera', choices: ['ph:flag', 'ph:warning'] },
	/** The call bar in a game (online play, Trevor 2026-12-17: "i meant actual in-game"). */
	mic: { label: 'Microphone on', choices: ['ph:microphone'] },
	camera: { label: 'Camera', choices: ['ph:video-camera'] },
	/** Pins a face first among the call's faces, several at once (Trevor, 2026-12-17). */
	pinFace: { label: 'Pin', choices: ['ph:push-pin'] },
	unpinFace: { label: 'Unpin', choices: ['ph:push-pin-slash'] },
	/**
	 * Back to town (plan U2): the Storyteller calls the players back, on the day timer (Trevor,
	 * 2026-11-01). Its own icon, not the timer's sound.
	 */
	callTown: { label: 'Back to town', choices: ['ph:megaphone', 'ph:megaphone-simple'] },
	/** The Storyteller's soundboard (plan U6): bells at a tap. */
	soundboard: { label: 'Soundboard', choices: ['ph:bell-simple-ringing', 'ph:bell'] },
	/** Holds the soundboard and day and night sound where they are (Trevor, 2026-10-27). */
	soundPause: { label: 'Pause sound', choices: ['ph:pause', 'ph:pause-circle'] },
	soundResume: { label: 'Resume sound', choices: ['ph:play', 'ph:play-circle'] },
	/** Plays the sound picked in the pane's Sounds, and stops it (Trevor, 2026-11-19). */
	soundPlay: { label: 'Play sound', choices: ['ph:play-circle', 'ph:play'] },
	soundStop: { label: 'Stop sound', choices: ['ph:stop-circle', 'ph:stop'] },
	/** A game's recording (Pro), on the Recordings page and its player. */
	recording: { label: 'Recording', choices: ['ph:record', 'ph:film-reel'] },
	recordingPlay: { label: 'Play recording', choices: ['ph:play', 'ph:play-circle'] },
	recordingPause: { label: 'Pause recording', choices: ['ph:pause', 'ph:pause-circle'] },
	/** A scheduled game into the person's own calendar (plan M171). */
	calendarAdd: { label: 'Add to calendar', choices: ['ph:calendar-plus'], later: true },
	/** Conventions and other events outside the app (plan M229). */
	events: { label: 'Events', choices: ['ph:calendar-star', 'ph:calendar-dots'] },
	alerts: { label: 'Game alerts', choices: ['ph:bell'] },
	follow: { label: 'Follow', choices: ['ph:user-plus'] },
	home: { label: 'Home', choices: ['ph:house', 'ph:house-simple'] },
	settings: { label: 'Settings', choices: ['ph:gear', 'ph:gear-six', 'ph:sliders'] },
	account: { label: 'Account', choices: ['ph:user-circle', 'ph:user'] },
	/** The menu's Profile button, apart from Account's icon (Trevor, 2026-11-15). */
	profile: { label: 'Profile', choices: ['ph:identification-badge', 'ph:user-focus'] },
	friends: { label: 'Friends', choices: ['ph:handshake', 'ph:address-book'] },
	block: { label: 'Block', choices: ['ph:user-minus', 'ph:prohibit'] },
	/** Groups people ask to join, apart from friends (plan M119). */
	groups: { label: 'Groups', choices: ['ph:users-four', 'ph:campfire'] },
	/** Admins' Accounts page (plan S27): every account, not your own. */
	accounts: { label: 'Accounts', choices: ['ph:user-list', 'ph:users'] },
	/** Pro given free, on admins' Accounts page. */
	/** The menu's pages not open to everyone yet, for admins (Trevor, 2026-12-28). */
	alpha: { label: 'Alpha', choices: ['ph:test-tube', 'ph:flask'], later: true },
	gift: { label: 'Given free', choices: ['ph:gift', 'ph:hand-heart'], later: true },
	appearance: { label: 'Appearance', choices: ['ph:palette', 'ph:paint-brush'] },
	language: { label: 'Language', choices: ['ph:translate', 'ph:globe'] },
	fonts: { label: 'Fonts', choices: ['ph:text-aa', 'ph:text-t'] },
	icons: { label: 'Icons', choices: ['ph:shapes', 'ph:smiley'] },
	/** Board and Tokens settings, each its own (Trevor, 2026-10-19). */
	boardSettings: { label: 'Board settings', choices: ['ph:circle-dashed', 'ph:circles-three'] },
	tokenSettings: { label: 'Token settings', choices: ['ph:poker-chip', 'ph:coin'] },
	close: { label: 'Close', choices: ['ph:x', 'ph:x-circle'] },
	menu: { label: 'Menu', choices: ['ph:list', 'ph:dots-three-vertical'] },
	info: { label: 'Info', choices: ['ph:info', 'ph:question'] },
	faq: { label: 'FAQ', choices: ['ph:question', 'ph:info'] },
	news: { label: 'News', choices: ['ph:newspaper', 'ph:megaphone-simple'] },
	about: { label: 'About', choices: ['ph:identification-card', 'ph:info'] },
	/** The Credits page: who made what the app uses (Trevor, 2026-10-28). */
	credits: { label: 'Credits', choices: ['ph:scroll', 'ph:certificate'] },
	/** The Plans page, Free Forever beside Pro (Trevor, 2026-12-22). */
	support: { label: 'Support', choices: ['ph:coffee', 'ph:hand-coins'] },
	/** The Support page, for giving more than Pro costs (Trevor, 2026-12-24). */
	sponsor: { label: 'Sponsor', choices: ['ph:hand-heart', 'ph:heart'] },
	deck: { label: 'Cards', choices: ['ph:cards'] },
	back: { label: 'Back', choices: ['ph:caret-left', 'ph:arrow-left'] },
	forward: { label: 'Forward', choices: ['ph:caret-right', 'ph:arrow-right'] },
	check: { label: 'Selected', choices: ['ph:check'] },
	random: { label: 'Random selection', choices: ['ph:shuffle', 'ph:dice-five'] },
	/** The dice of the open table. */
	roll: { label: 'Roll', choices: ['ph:dice-five', 'ph:dice-three'] },
	/** The same dice up close. */
	bigRoll: { label: 'Big roll', choices: ['ph:magnifying-glass-plus', 'ph:arrows-out-simple'] },
	/** Deal at random on the Draw page: the bag split out to the seats, not the shuffle of Random selection (Trevor, 2026-10-29). */
	deal: { label: 'Deal at random', choices: ['ph:arrows-split', 'ph:cards'] },
	/** Takes a card of the open table into your hand. */
	takeInHand: { label: 'Take into hand', choices: ['ph:cards', 'ph:hand-grabbing'], later: true },
	latePlayer: { label: 'Add late player', choices: ['ph:user-plus', 'ph:plus-circle'] },
	clearSelection: { label: 'Clear selection', choices: ['ph:eraser', 'ph:x-circle'] },
	/** Only what a change alters, before and after (the late player screen, Trevor 2026-10-31). */
	changes: { label: 'Changes', choices: ['ph:git-diff', 'ph:arrows-left-right'] },
	selectedOnly: { label: 'Show only selected', choices: ['ph:list-checks', 'ph:check-square'] },
	expand: { label: 'Show or hide a section', choices: ['ph:caret-down', 'ph:caret-circle-down'] },
	wiki: { label: 'Outside link', choices: ['ph:arrow-square-out', 'ph:book-open-text'] },
	status: { label: 'Status', choices: ['ph:pulse', 'ph:heartbeat'] },
	openInNewTab: { label: 'Open in a new tab', choices: ['ph:arrow-square-out'] },
	zoomIn: { label: 'Zoom in', choices: ['ph:plus'] },
	zoomOut: { label: 'Zoom out', choices: ['ph:minus'] },
	/** A dice tray on the open table. */
	tray: { label: 'Dice tray', choices: ['ph:rectangle', 'ph:square'] },
	/** Every page of a rulebook, small. */
	pages: { label: 'Pages', choices: ['ph:squares-four'] },
	search: { label: 'Search', choices: ['ph:magnifying-glass'] },
	print: { label: 'Print', choices: ['ph:printer'] },
	pasteJson: { label: 'Paste JSON', choices: ['ph:clipboard-text', 'ph:clipboard'] },
	signOut: { label: 'Sign out', choices: ['ph:sign-out'] },
	leave: { label: 'Leave', choices: ['ph:sign-out', 'ph:door'], later: true },
	uploadFile: { label: 'Upload file', choices: ['ph:upload-simple', 'ph:file-arrow-up'] },
	/** Reads a script from a photo of its printed sheet (plan M54). */
	photo: { label: 'Take a photo', choices: ['ph:camera-plus', 'ph:camera'] },
	/** Reads a script from a photo already on the device (Trevor, 2026-11-06). */
	choosePhoto: { label: 'Choose a photo', choices: ['ph:image', 'ph:images'] },
	/** The step-by-step log of a script read from a photo or file (Trevor, 2026-11-06). */
	importLog: { label: 'Read log', choices: ['ph:list-magnifying-glass', 'ph:scroll'] },
	/** The pictures a script was read from, with each read line marked (Trevor, 2026-11-15). */
	scanPictures: { label: 'Pictures read', choices: ['ph:image-square', 'ph:frame-corners'] },
	pasteLink: { label: 'Paste link', choices: ['ph:link', 'ph:link-simple'] },
	changeKind: { label: 'Change kind', choices: ['ph:swap', 'ph:arrows-left-right'] },
	unlink: { label: 'Unlink', choices: ['ph:link-break', 'ph:link-simple-break'] },
	quickPlay: { label: 'Play script', choices: ['ph:play', 'ph:play-circle'] },
	report: { label: 'Report a problem', choices: ['ph:bug', 'ph:flag'] },
	reference: { label: 'Character reference', choices: ['ph:books', 'ph:book-bookmark'] },
	/** The File guide: how to write each kind of Workshop file (Trevor, 2026-12-22). */
	fileGuide: { label: 'File guide', choices: ['ph:file-text', 'ph:file-code'] },
	/** The menu's Legal section: paper, not a lock (Trevor, 2026-12-31). */
	legal: { label: 'Legal', choices: ['ph:file-text', 'ph:scroll'] },
	/** An ended game's board, by whole night or day (plan M187). */
	stageBack: { label: 'Previous night or day', choices: ['ph:caret-double-left'] },
	stageForward: { label: 'Next night or day', choices: ['ph:caret-double-right'] },
	glossary: { label: 'Glossary', choices: ['ph:book-open-text', 'ph:list-magnifying-glass'] },
	warning: { label: 'Warning', choices: ['ph:warning', 'ph:warning-circle'] },
	sort: { label: 'Sort', choices: ['ph:arrows-down-up'] },
	columns: { label: 'Columns', choices: ['ph:sliders-horizontal', 'ph:list-dashes'] },
	sortAscending: { label: 'Sorted ascending', choices: ['ph:caret-up', 'ph:sort-ascending'] },
	sortDescending: { label: 'Sorted descending', choices: ['ph:caret-down', 'ph:sort-descending'] },
	filter: { label: 'Filter', choices: ['ph:funnel'] },
	/** Characters a game keeps out (game modes' Restricted characters). */
	restricted: { label: 'Restricted characters', choices: ['ph:prohibit', 'ph:prohibit-inset'] },
	assistance: { label: 'Storyteller', choices: ['ph:lifebuoy', 'ph:hand-heart'] },
	remove: { label: 'Remove', choices: ['ph:trash', 'ph:trash-simple'] },
	save: { label: 'Save', choices: ['ph:bookmark-simple', 'ph:floppy-disk'] },
	convert: { label: 'Convert a script', choices: ['ph:user-switch', 'ph:swap'], later: true },
	connector: { label: 'Connector', choices: ['ph:plugs-connected'] },
	/** Reporting a Workshop item, review or issue to the admins; `report` is a problem to fix. */
	flag: { label: 'Report to the admins', choices: ['ph:flag', 'ph:warning'] },
	/** A Workshop item's reviews: it is recommended, or not (Trevor, 2026-12-18). */
	recommend: { label: 'Recommend', choices: ['ph:thumbs-up'] },
	notRecommend: { label: 'Do not recommend', choices: ['ph:thumbs-down'] },
	favourite: { label: 'Favourite', choices: ['ph:star', 'ph:heart'] },
	/** An achievement, and the Workshop's and Library's achievements sets (2026-12-18). */
	achievement: { label: 'Achievement', choices: ['ph:medal', 'ph:trophy'] },
	/** A laurel round a seat, and the Workshop's and Library's laurels (2026-12-18). */
	laurel: { label: 'Laurel', choices: ['ph:flower-lotus', 'ph:plant'] },
	/** The Background builder, and each kind of layer in it (M201). */
	background: { label: 'Background', choices: ['ph:mountains', 'ph:image-square'] },
	layerColour: { label: 'Colour layer', choices: ['ph:gradient', 'ph:palette'] },
	layerClouds: { label: 'Clouds layer', choices: ['ph:cloud', 'ph:cloud-fog'] },
	layerGlow: { label: 'Glow layer', choices: ['ph:sun-dim', 'ph:lamp'] },
	layerGrain: { label: 'Grain layer', choices: ['ph:dots-nine', 'ph:grains'] },
	layerParticles: { label: 'Particles layer', choices: ['ph:sparkle', 'ph:snowflake'] },
	layerLightning: { label: 'Lightning layer', choices: ['ph:lightning'] },
	layerMeteors: { label: 'Shooting stars layer', choices: ['ph:shooting-star'] },
	layerShader: { label: 'Shader layer', choices: ['ph:code', 'ph:brackets-curly'] },
	layerBand: { label: 'Band of a laurel', choices: ['ph:circle', 'ph:circle-notch'] },
	layerRing: { label: 'Ring of shapes', choices: ['ph:circle-dashed', 'ph:spinner'] },
	layerPiece: { label: 'Single piece', choices: ['ph:diamond', 'ph:shapes'] },
	layerPicture: { label: 'Picture layer', choices: ['ph:image', 'ph:image-square'] },
	/** How a laurel moves, and the Workshop's and Library's laurel motions (2026-12-24). */
	motion: { label: 'Laurel motion', choices: ['ph:wind', 'ph:waves'] },
	/** A collection of Workshop items, and adding one to it (Trevor, 2026-12-18). */
	bundle: { label: 'Collection', choices: ['ph:stack'] },
	/** Showing the same things as cards with icons, or as a list. */
	asIcons: { label: 'Show as icons', choices: ['ph:grid-four'] },
	asList: { label: 'Show as a list', choices: ['ph:list-bullets'] },
	discover: { label: 'Discover', choices: ['ph:compass'] },
	categories: { label: 'Categories', choices: ['ph:squares-four'] },
	charts: { label: 'Charts', choices: ['ph:chart-bar'] },
	publish: { label: 'Publish', choices: ['ph:storefront', 'ph:upload-simple'] },
	bothWays: { label: 'Works both ways', choices: ['ph:arrows-left-right', 'ph:swap'], later: true },
	swap: { label: 'Swap seats', choices: ['ph:arrows-left-right', 'ph:swap'] },
	alignment: { label: 'Change alignment', choices: ['ph:yin-yang', 'ph:scales'] },
	/**
	 * Every edit, rename or change-in-place button: the one pencil (Trevor, 2026-10-23). Was
	 * `rename` until then; saved overrides under that name still load (preferences.ts).
	 */
	edit: { label: 'Edit', choices: ['ph:pencil-simple', 'ph:user-switch'] },
	move: { label: 'Move', choices: ['ph:arrow-bend-up-right'] },
	/** One place higher or lower in a list the user orders, e.g. a ranked ballot (2026-10-26). */
	moveUp: { label: 'Move up', choices: ['ph:arrow-up', 'ph:caret-up'] },
	moveDown: { label: 'Move down', choices: ['ph:arrow-down', 'ph:caret-down'] },
	traveller: {
		label: 'Player who joined late',
		choices: ['ph:person-simple-walk', 'ph:user-plus']
	},
	fabled: { label: 'Rule characters', choices: ['ph:sparkle'] },
	grimoire: { label: 'Board', choices: ['ph:users-four', 'ph:circle-dashed'] },
	arrange: { label: 'Seating', choices: ['ph:arrows-out-cardinal', 'ph:hand-grabbing'] },
	more: { label: 'More actions', choices: ['ph:dots-three', 'ph:dots-three-vertical'] },
	history: { label: 'History', choices: ['ph:clock-counter-clockwise', 'ph:list-bullets'] },
	/** A History line's Restore: the history symbol, not a word (Trevor, 2026-11-19). */
	restore: {
		label: 'Restore',
		choices: ['ph:clock-counter-clockwise', 'ph:arrow-counter-clockwise']
	},
	join: { label: 'Join game', choices: ['ph:sign-in', 'ph:door-open'] },
	/** Share grim, once the game is over: not Share, which is the room's join link (Trevor, 2026-11-15). */
	shareGrim: { label: 'Share grim', choices: ['ph:paper-plane-tilt', 'ph:book-open'] },
	share: { label: 'Share', choices: ['ph:share-network', 'ph:qr-code'] },
	/** Reads a QR code with the camera (Join game). */
	scan: { label: 'Scan a code', choices: ['ph:camera', 'ph:scan'] },
	copy: { label: 'Copy', choices: ['ph:copy', 'ph:copy-simple'] },
	iosShare: { label: 'Share (iPhone)', choices: ['ph:export'] },
	addToHome: { label: 'Add to Home Screen', choices: ['ph:plus-square'] },
	openBrowser: { label: 'Open in browser', choices: ['ph:compass'] },
	browserMenu: { label: 'Browser menu', choices: ['ph:dots-three-vertical'] },
	data: { label: 'Data', choices: ['ph:database', 'ph:hard-drives'] },
	/** What apps and scripts may call. */
	api: { label: 'API', choices: ['ph:terminal-window', 'ph:plugs-connected'] },
	diagnostics: { label: 'Diagnostics', choices: ['ph:stethoscope', 'ph:heartbeat'] },
	/** The scratch pad's drawing tool only; an edit button is `edit` (grim/icon-meaning). */
	pen: { label: 'Pen', choices: ['ph:pen-nib', 'ph:pencil-simple-line'] },
	eraser: { label: 'Eraser', choices: ['ph:eraser'] },
	/** Locks a scratch pad so a stray touch can't draw on it. */
	lock: { label: 'Lock', choices: ['ph:lock-simple', 'ph:lock'] },
	/** Hides what is written, e.g. a scratch pad's preview in the notes list. */
	hide: { label: 'Hide', choices: ['ph:eye-slash', 'ph:eye-closed'] },
	/** Shows what is masked, e.g. a password as it is typed. */
	show: { label: 'Show', choices: ['ph:eye'] },
	library: { label: 'Library', choices: ['ph:bookmarks-simple', 'ph:archive'] },
	folder: { label: 'Folder', choices: ['ph:folder', 'ph:folder-simple'] },
	tag: { label: 'Tag', choices: ['ph:tag', 'ph:tag-simple'] },
	/** Shows or hides the Library's preview beside the list. */
	preview: { label: 'Preview', choices: ['ph:sidebar-simple', 'ph:square-split-horizontal'] },
	/** Opens an item from its preview into a window over the page. */
	openItem: { label: 'Open', choices: ['ph:arrow-square-out', 'ph:frame-corners'] },
	fullScreen: { label: 'Full screen', choices: ['ph:arrows-out', 'ph:corners-out'] },
	exitFullScreen: { label: 'Exit full screen', choices: ['ph:arrows-in', 'ph:corners-in'] },
	/** Moves the panels beside a game's board (plan M225). */
	movePanels: { label: 'Move panels', choices: ['ph:layout', 'ph:squares-four'] },
	/** The menus and panels a game on the open table brings with it (plan M251). */
	gameScreens: { label: 'Game screens', choices: ['ph:app-window', 'ph:browser'] },
	/** A laptop's game pane across the screen, apart from Full screen's corners beside it. */
	paneFullWidth: {
		label: 'Full width',
		choices: ['ph:arrows-out-line-horizontal', 'ph:arrow-line-left']
	},
	paneBeside: {
		label: 'Back beside',
		choices: ['ph:arrows-in-line-horizontal', 'ph:arrow-line-right']
	},
	/** Closes a game's sidebar to its tabs, and opens it (Trevor, 2027-01-01). */
	sidebarShut: {
		label: 'Close sidebar',
		choices: ['ph:arrow-line-right', 'ph:caret-double-right']
	},
	sidebarOpen: { label: 'Open sidebar', choices: ['ph:arrow-line-left', 'ph:caret-double-left'] },
	showToPlayer: { label: 'Show to player', choices: ['ph:eye', 'ph:device-mobile'] },
	/** Covers the whole screen, so a glance at it shows nothing (Trevor, 2026-10-26); a screen
	 * pulled down over the board (Trevor, 2026-10-27: "I do like projector screen. Feels like a
	 * cover"). */
	cover: { label: 'Cover the screen', choices: ['ph:projector-screen', 'ph:monitor'] },
	/** Sharing this device's screen in the call (Trevor, 2026-12-23). */
	shareScreen: { label: 'Share your screen', choices: ['ph:monitor-arrow-up', 'ph:monitor'] },
	stopShare: { label: 'Stop sharing', choices: ['ph:stop-circle', 'ph:stop'] },
	/** A Public Town display, the screen in the middle of the table (Trevor, 2026-12-18). */
	publicTown: { label: 'Public Town', choices: ['ph:device-tablet', 'ph:monitor'] },
	/** A shared grim drawn in the Storyteller's board's shape (Trevor, 2026-10-27). */
	boardShape: { label: "Storyteller's board shape", choices: ['ph:crop', 'ph:selection'] },
	/** Someone is watching the view-only grimoire (Trevor, 2026-10-20). */
	watchers: { label: 'Watching', choices: ['ph:eye', 'ph:binoculars'] },
	/** Players' feedback on a finished game (Trevor, 2026-10-25). */
	feedback: { label: 'Player feedback', choices: ['ph:star-half', 'ph:chat-centered-text'] },
	/** Players' messages to the Storyteller, and the Storyteller's Messages (Trevor, 2026-10-27). */
	messages: { label: 'Messages', choices: ['ph:chat-text', 'ph:envelope-simple'] },
	/** The forum, apart from Messages' one bubble (Trevor, 2026-12-23). */
	forum: { label: 'Forum', choices: ['ph:chats', 'ph:megaphone'] },
	/** The rules of conduct accepted for a room, under its chats (Trevor, 2026-12-22). */
	conduct: { label: 'Rules of conduct', choices: ['ph:shield-check', 'ph:list-checks'] },
	/** Answer one chat line (Trevor, 2026-12-17: "allow responding and reacting to individual lines"). */
	reply: { label: 'Reply', choices: ['ph:arrow-bend-up-left'] },
	/** React to one chat line. */
	react: { label: 'React', choices: ['ph:smiley'] },
	/** A player's phone on Players (Trevor, 2026-10-30: "a checkmark, x or none or some other symbols"). */
	phoneHere: { label: 'Device here', choices: ['ph:check-circle', 'ph:device-mobile'] },
	phoneAway: { label: 'Device away', choices: ['ph:moon', 'ph:clock'] },
	noPhone: { label: 'No device', choices: ['ph:minus-circle', 'ph:minus'] },
	roleSeen: { label: 'Has seen their character', choices: ['ph:eye', 'ph:check'] },
	/** Opens Your character from the status line while players may see theirs (Trevor, 2026-11-03). */
	yourCharacter: { label: 'Your character', choices: ['ph:mask-happy', 'ph:user-circle'] },
	/** Count off (plan J40): players count round the clock from number 1. */
	countOff: { label: 'Count off', choices: ['ph:clock-clockwise', 'ph:list-numbers'] },
	/**
	 * Seating on the grim (plan J38), unlocked: phones may move their own seat. Locked, it shows
	 * `lock`; the padlock shows the state, never a colour (Trevor, 2026-11-06).
	 */
	unlock: { label: 'Unlocked', choices: ['ph:lock-simple-open', 'ph:lock-open'] },
	rotateAnticlockwise: { label: 'Rotate anticlockwise', choices: ['ph:arrow-arc-left'] },
	rotateClockwise: { label: 'Rotate clockwise', choices: ['ph:arrow-arc-right'] },
	spread: { label: 'Distribute', choices: ['ph:circle-dashed', 'ph:dots-three-circle'] },
	/** The room map (plan M105): seat spots and blockers. */
	roomMap: { label: 'Space map', choices: ['ph:map-trifold', 'ph:armchair'] },
	seatSpot: { label: 'Seat spot', choices: ['ph:map-pin', 'ph:user-circle-plus'] },
	blocker: { label: 'Blocker', choices: ['ph:square', 'ph:rectangle'] },
	drawOutline: { label: 'Draw a blocker', choices: ['ph:polygon', 'ph:pencil-simple-line'] },
	/** The room before a game, where people gather (Trevor, 2026-12-22). */
	room: { label: 'Room', choices: ['ph:door-open', 'ph:armchair'] },
	/** Places to talk apart by day (plan M231). */
	places: { label: 'Rooms by day', choices: ['ph:signpost', 'ph:map-pin'] },
	/** Room transfer: the room goes to another Storyteller's device (Trevor, 2026-10-28). */
	transfer: { label: 'Room transfer', choices: ['ph:hand-arrow-up', 'ph:arrow-square-out'] },
	/** Sites a profile's links lead to (Trevor, 2026-12-23), each by its own mark. */
	siteYoutube: { label: 'YouTube', choices: ['ph:youtube-logo'], later: true },
	siteTwitch: { label: 'Twitch', choices: ['ph:twitch-logo'], later: true },
	siteTiktok: { label: 'TikTok', choices: ['ph:tiktok-logo'], later: true },
	siteInstagram: { label: 'Instagram', choices: ['ph:instagram-logo'], later: true },
	siteX: { label: 'X', choices: ['ph:x-logo'], later: true },
	siteBluesky: { label: 'Bluesky', choices: ['ph:butterfly'], later: true },
	siteDiscord: { label: 'Discord', choices: ['ph:discord-logo'], later: true },
	siteFacebook: { label: 'Facebook', choices: ['ph:facebook-logo'], later: true },
	siteReddit: { label: 'Reddit', choices: ['ph:reddit-logo'], later: true },
	sitePatreon: { label: 'Patreon', choices: ['ph:patreon-logo'], later: true },
	siteGithub: { label: 'GitHub', choices: ['ph:github-logo'], later: true },
	/** The other services the app works with (Trevor, 2026-12-31). */
	extensions: { label: 'Extensions', choices: ['ph:puzzle-piece', 'ph:plug'] },
	/** Playing online, not round one table (Trevor, 2027-01-01). */
	online: { label: 'Online', choices: ['ph:globe-simple', 'ph:globe'], later: true },
	/** A link to any other site. */
	website: { label: 'Website', choices: ['ph:globe-simple'], later: true },
	/** Marks an opened message unread again (Trevor, 2026-10-28: "an eyeball next to the x"). */
	markUnread: { label: 'Mark as unread', choices: ['ph:eye', 'ph:eye-closed'] },
	/** What an info token asks for when shown, on its tile (Trevor, 2026-10-18). */
	asksText: { label: 'Asks for words', choices: ['ph:text-t', 'ph:textbox'] },
	/** A quick card's words wrap to fill it, or keep each typed line whole (Trevor, 2026-11-18). */
	wrapLines: { label: 'Wrap lines', choices: ['ph:arrow-u-down-left', 'ph:text-align-left'] },
	asksNumber: { label: 'Asks for a number', choices: ['ph:hash', 'ph:calculator'] },
	asksChoices: { label: 'Asks for an answer', choices: ['ph:list-bullets', 'ph:list-checks'] },
	asksCharacters: { label: 'Asks for characters', choices: ['ph:user-circle', 'ph:users'] },
	/** The one-time info token, used once and never saved. */
	quickCard: { label: 'Quick card', choices: ['ph:lightning', 'ph:timer'] }
} as const satisfies Record<string, IconSlotInfo>;

export type IconSlot = keyof typeof ICON_SLOTS;
export const iconSlots = Object.keys(ICON_SLOTS) as IconSlot[];

/** Phosphor weights; each one is a user-selectable icon set. */
export const PHOSPHOR_WEIGHTS = ['regular', 'thin', 'light', 'bold', 'fill', 'duotone'] as const;
export type PhosphorWeight = (typeof PHOSPHOR_WEIGHTS)[number];

export interface IconSet {
	id: IconSetId;
	label: string;
	weight: PhosphorWeight;
}

export type IconSetId = `ph-${PhosphorWeight}`;

export const ICON_SETS: readonly IconSet[] = PHOSPHOR_WEIGHTS.map((weight) => ({
	id: `ph-${weight}`,
	label: weight[0].toUpperCase() + weight.slice(1),
	weight
}));

export function isIconSetId(value: unknown): value is IconSetId {
	return ICON_SETS.some((set) => set.id === value);
}

export function isIconChoice(slot: IconSlot, id: unknown): id is string {
	return (ICON_SLOTS[slot].choices as readonly string[]).includes(id as string);
}

/** Applies a Phosphor weight to a base id: `ph:skull` + fill -> `ph:skull-fill`. */
export function withWeight(id: string, weight: PhosphorWeight): string {
	if (!id.startsWith('ph:') || weight === 'regular') return id;
	return `${id}-${weight}`;
}

/**
 * Shapes for face-down bag tiles (Settings > Bag tile labels > Symbols). Not slots: each one
 * is a mark, not a concept the user re-picks.
 */
export const TILE_SYMBOL_ICONS = [
	'ph:star',
	'ph:moon',
	'ph:sun',
	'ph:heart',
	'ph:spade',
	'ph:club',
	'ph:diamond',
	'ph:triangle',
	'ph:square',
	'ph:hexagon',
	'ph:lightning',
	'ph:flower',
	'ph:leaf',
	'ph:anchor',
	'ph:crown',
	'ph:key',
	'ph:bell',
	'ph:feather',
	'ph:eye',
	'ph:fish',
	'ph:bird',
	'ph:cat',
	'ph:tree',
	'ph:snowflake',
	'ph:umbrella'
] as const;

/**
 * Each slot's default base Iconify id, deduplicated and sorted: what most screens draw. A slot
 * marked `later` is left out.
 */
export function defaultIconIds(): string[] {
	const slots = iconSlots.map((slot): IconSlotInfo => ICON_SLOTS[slot]);
	return [...new Set(slots.filter((slot) => !slot.later).map((slot) => slot.choices[0]))].sort();
}

/** Every base Iconify id offered by the catalogue, deduplicated and sorted. */
export function catalogueIconIds(): string[] {
	const ids = new Set<string>([...TILE_SYMBOL_ICONS]);
	for (const slot of iconSlots) for (const id of ICON_SLOTS[slot].choices) ids.add(id);
	return [...ids].sort();
}
