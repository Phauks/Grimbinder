import { APP_NAME } from '#lib/core/brand.ts';

/** The Account page, sign-in and profile scripts (src/lib/features/account). */
export const account = {
	'account.pageTitle': `Account · ${APP_NAME}`,
	'account.title': 'Account',
	'account.card.signedOut': 'Not signed in',

	'account.signIn.title': 'Sign in',
	'account.signIn.orUp': 'Sign in or sign up',
	'account.signIn.checking': 'Checking…',
	'account.signIn.offline': 'You are offline. Connect to sign in.',
	'account.signIn.email': 'Email address',
	'account.signIn.unavailable': 'Signing in is not available yet on this site.',
	'account.signIn.password': 'Password',
	'account.signIn.remember': 'Keep me signed in',
	'account.signIn.emailCode': 'Email me a code',
	'account.signIn.create': 'Create account',
	'account.signIn.badPassword': 'A password is {min} to {max} characters.',
	'account.signIn.sendCode': 'Send code',
	'account.signIn.codeSentTo': 'Code sent to {email}',
	'account.signIn.previewCode': 'Preview build: no email is sent. Your code is {code}.',
	'account.signIn.checkEmail': 'Check your email. The code works for 10 minutes.',
	'account.signIn.changeEmail': 'Change email',
	'account.signIn.change': 'Change',
	'account.signIn.resend': 'Send a new code',
	'account.signIn.resendIn': 'New code in {time}',
	'account.signIn.next': 'Next',
	'account.signIn.welcomeBack': 'Welcome back',
	'account.signIn.createTitle': 'Create your account',
	'account.signIn.noAccount': 'No account uses this email yet.',
	'account.signIn.usernameGone':
		'Someone just took that username. Choose another in Account settings.',
	'account.signIn.codeTitle': 'Check your email',
	'account.signIn.passwordTitle': 'Enter your password',
	'account.signIn.usePassword': 'Use my password',
	'account.signIn.forgot': 'Forgot it? Email me a code',
	'account.signIn.clearCode': 'Clear code',
	'account.signIn.submit': 'Sign in',
	'account.signIn.badEmail': 'Enter a valid email address.',
	'account.signIn.badCode': 'Enter the {length}-digit code.',
	'account.signIn.linkFailed': "This sign-in link didn't work: {reason}",
	'account.signIn.done': 'Signed in as {email}',

	'account.you.username': 'Username',
	'account.you.email': 'Email',
	'account.you.id': 'Account ID',
	'account.you.copyId': 'Copy account ID',
	'account.you.copyIdFailed': 'The account ID could not be copied',
	'account.you.since': 'Since',
	'account.you.sinceDate': 'Since {date}',
	'account.you.signingIn': 'Signing in',
	'account.you.password': 'Password',
	'account.you.type': 'Account type',
	'account.you.typeUser': 'User',
	'account.you.typeAdmin': 'Admin',
	'account.you.passwordSet': 'Set',
	'account.password.title': 'Set password',
	'account.password.label': 'New password',
	'account.password.rules':
		'{min} to {max} characters. Your other devices are signed out. You can always sign in with an emailed code instead.',
	'account.password.saved': 'Your password is set',
	'account.username.title': 'Change username',
	'account.username.label': 'Username',
	'account.username.rules': '{min} to {max} letters A-Z, digits, dots, dashes or underscores.',
	'account.username.oldKept': 'Your old username stays yours for 90 days.',
	'account.username.saved': 'Your username is now {name}',
	'account.changeEmail.title': 'Change email',
	'account.changeEmail.newEmail': 'New email address',
	'account.changeEmail.code': 'Code',
	'account.changeEmail.howItWorks':
		'We email a code to the new address. Your old address gets a notice once it changes.',
	'account.changeEmail.done': 'Your email is now {email}',
	'account.signOut': 'Sign out',
	'account.signedOut': 'Signed out on this device',
	'account.failed': 'That did not work',
	'account.loading': 'Loading…',
	'account.privacy.title': 'Terms and Privacy policy',
	'account.privacy.creating': 'To create your account, accept the Terms and Privacy policy.',
	'account.privacy.signIn': 'Before you sign in, accept the Terms and Privacy policy.',
	'account.privacy.read': 'Read the Privacy policy',
	'account.privacy.readTerms': 'Read the Terms',
	'account.privacy.accept': 'I am {age} or over and accept the Terms and Privacy policy',
	'account.privacy.declined': 'Signing in needs the Terms and Privacy policy accepted.',
	// Asked once, before the first thing for adults; the ages are core/ages.ts's.
	'account.adult.title': 'Are you {age} or over?',
	'account.adult.publicGames':
		'Public games are played with people you don’t know, so they are for adults.',
	'account.adult.profileLinks':
		'Showing your links to everyone is for adults, because they lead people you don’t know to your other accounts. Your friends see them either way.',
	'account.adult.profileFlags':
		'Showing your flags to everyone is for adults, because a flag can tell people you don’t know something personal about you. Friends can see them at any age, if you turn that on.',
	'account.adult.recording':
		'Being recorded is for adults, because a recording can be downloaded and shared.',
	'account.adult.pro': 'Paying is a contract, so it is for adults.',
	'account.adult.accountKeeps': 'We ask once, and your account keeps your answer.',
	'account.adult.deviceKeeps': 'We ask once, and this device keeps your answer.',
	'account.adult.confirm': 'I am {age} or over',
	'account.adult.row': '{age} or over',
	'account.adult.said': 'You said so on {date}',
	'account.adult.notSaid': 'Not said yet',
	'account.adult.takeBackTitle': 'Take back your answer?',
	'account.adult.takeBackText': 'Anything here for people {age} or over asks you again.',
	'account.offline': 'You are offline.',
	'account.firstSync.title': "Add this device's data to your account?",
	'account.firstSync.text': 'Nothing is deleted from this device or your account.',
	'account.firstSync.script': { one: '{count} script', other: '{count} scripts' },
	'account.firstSync.library-labels': {
		one: '{count} Library folder, tag or name',
		other: '{count} Library folders, tags and names'
	},
	'account.firstSync.collection': {
		one: '{count} character collection',
		other: '{count} character collections'
	},
	'account.firstSync.game-file': {
		one: '{count} game, game mode or special rule',
		other: '{count} games, game modes and special rules'
	},
	'account.firstSync.game': { one: '{count} saved game', other: '{count} saved games' },
	'account.firstSync.record': {
		one: '{count} campaign or game record',
		other: '{count} campaigns and game records'
	},
	'account.firstSync.library-item': {
		one: '{count} character, info token or other Library item',
		other: '{count} characters, info tokens and other Library items'
	},
	'account.firstSync.notes': {
		one: 'Player notes for {count} script',
		other: 'Player notes for {count} scripts'
	},
	'account.firstSync.media': {
		one: '{count} picture, art pack or sound pack',
		other: '{count} pictures, art packs and sound packs'
	},
	'account.sync.full': 'Your account is full',
	'account.sync.fullDetail':
		'It has no room for more pictures and sounds. New ones stay on this device only.',
	'account.sync.gameTwice': 'A game changed on two devices',
	'account.sync.gameTwiceDetail': 'Both versions are kept in your saved games.',
	'account.sync.otherDevice': '{name} (other device)',

	'account.devices.title': 'Signed-in devices',
	'account.devices.thisDevice': '{device} (this device)',
	'account.devices.signOut': 'Sign out',
	'account.devices.signOutDevice': 'Sign out {device}',
	'account.devices.signOutOthers': 'Sign out other devices',
	'account.devices.where': '{place}, last used {date}',

	'account.data.title': 'Your data',
	'account.data.download': 'Download my data',
	'account.data.import': 'Import data',
	'account.data.downloadLine': 'Everything your account holds, as one file.',
	'account.data.downloadButton': 'Download',
	'account.data.importLine': 'Adds a Download my data file. Nothing is replaced.',
	'account.data.importButton': 'Import',
	'account.import.title': 'Import data',
	'account.import.text': 'From {file}. Nothing in your account is replaced.',
	'account.import.add': 'Items to add',
	'account.import.same': 'Already in your account',
	'account.import.skipped': 'Not imported',
	'account.import.notExport': 'This is not a Download my data file.',
	'account.import.newer':
		'This file is from a newer version of the app. Refresh the app, then try again.',
	'account.import.done': { one: '{count} item imported', other: '{count} items imported' },
	'account.data.delete': 'Delete account',
	'account.data.deleteLine':
		'Deletes your account, your profile scripts, friends, Workshop items and reports, and signs out every device. Games and scripts saved on this device stay.',
	'account.data.workshopGoes': {
		one: 'Your {count} Workshop item is taken down. Copies people downloaded stay on their devices.',
		other:
			'Your {count} Workshop items are taken down. Copies people downloaded stay on their devices.'
	},
	'account.data.workshopHandOver':
		'Your Workshop items are taken down, unless you hand one over to a collaborator here. Copies people downloaded stay on their devices.',
	'account.data.confirmTitle': 'Delete your account?',
	'account.data.confirmText':
		"This deletes your account and every script saved to your profile, and signs out all your devices. Scripts and games saved on this device stay here. This can't be undone.",
	'account.data.keep': 'Keep my account',
	'account.data.deleted': 'Your account and all its data were deleted',

	'account.api.offline': 'You are offline. Your account will be back when you reconnect.',
	'account.api.unreachable': 'Could not reach the server. Try again.',
	'account.api.httpStatus': 'The server answered with HTTP {status}.',

	'account.scripts.title': 'Your scripts',
	'account.scripts.loadFailed': 'Your scripts could not be loaded: {reason}',
	'account.scripts.retry': 'Try again',
	'account.scripts.none': 'None. Scripts you add on the Scripts page are saved here.',
	'account.scripts.untitled': 'Untitled script',
	'account.scripts.dialogTitle': 'Script',
	'account.scripts.online': 'Online',
	'account.scripts.localCopy': 'Local copy',
	'account.scripts.keptAs': 'Kept as',
	'account.scripts.keptOnline': 'Online: follows its online version',
	'account.scripts.onlineVersion': 'Online version',
	'account.scripts.cameFrom': 'Came from',
	'account.scripts.newerVersion': 'Newer version',
	'account.scripts.version': 'Version {version}',
	'account.scripts.linkChanged': 'The link has changed',
	'account.scripts.botcScripts': 'BotC Scripts #{id}, version {version}',
	'account.scripts.latest': 'This is the latest version.',
	'account.scripts.updated': 'Updated to the latest version.',
	'account.scripts.unlinked': 'This is now a local copy. It no longer follows the online version.',
	'account.scripts.unknownCharacters': 'This script has no characters this app knows.',
	'account.scripts.notAScript': 'The online version is not a script any more.',
	'account.scripts.onlineUnknownCharacters': 'The online version has no characters this app knows.',
	'account.scripts.nowCurrent': '{name} is now the current script',
	'account.scripts.removed': '{name} was removed from your profile',
	'account.scripts.remove': 'Remove',
	'account.scripts.unlink': 'Unlink',
	'account.scripts.update': 'Update',
	'account.scripts.check': 'Check for update',
	'account.scripts.use': 'Use',

	// Admins' Accounts page (plan S27).
	'account.admin.title': 'Accounts',
	'account.admin.listFailed': 'Could not load the accounts',
	'account.admin.actionFailed': 'The account could not be changed',
	'account.admin.adminsOnly': 'Only admin accounts see accounts.',
	'account.admin.devices': 'Signed-in devices',
	'account.admin.lastUsed': 'Last used',
	'account.admin.typeColumn': 'Type',
	'account.admin.devicesColumn': 'Devices',
	'account.admin.signOut': 'Sign out everywhere',
	'account.admin.signOutTitle': 'Sign out every device?',
	'account.admin.signOutText':
		'{email} is signed out on every device and signs in again with a code.',
	'account.admin.removeUsername': 'Remove username',
	'account.admin.removeUsernameTitle': 'Remove this username?',
	'account.admin.removeUsernameText':
		'{username} is freed for anyone to take. The account keeps everything else.',
	'account.admin.clearProfile': 'Clear profile',
	'account.admin.clearProfileTitle': 'Clear this profile?',
	'account.admin.clearProfileText':
		"This removes the picture, pronouns, tag-line, details, links and flags of {email} from their profile and their devices. The account keeps everything else. This can't be undone.",
	'account.admin.delete': 'Delete account',
	'account.admin.deleteTitle': 'Delete this account?',
	'account.admin.deleteText':
		"This deletes {email}, every script saved to its profile and its friends, and signs out all its devices. This can't be undone."
} as const;
