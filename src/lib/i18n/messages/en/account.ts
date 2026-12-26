import { APP_NAME } from '#lib/core/brand.ts';

/** The Account page, sign-in and profile scripts (src/lib/features/account). */
export const account = {
	'account.pageTitle': `Account · ${APP_NAME}`,
	'account.title': 'Account',
	'account.card.signedOut': 'Not signed in',

	// The first time our own app opens (Trevor, 2026-12-26).
	'account.firstOpen.title': 'Sign in, or continue as a guest',
	'account.firstOpen.account':
		'For public games, friends and groups, with your games and scripts on all your devices.',
	'account.firstOpen.guest': 'Continue as a guest',
	'account.firstOpen.guestCan': 'Run a game, or join one with its code. You can sign in later.',
	'account.signIn.title': 'Sign in',
	'account.signIn.pageTitle': `Sign in · ${APP_NAME}`,
	'account.signIn.orUp': 'Sign in or sign up',
	'account.signIn.checking': 'Checking…',
	'account.signIn.offline': "You're offline. Connect to the internet to sign in.",
	'account.signIn.email': 'Email address',
	'account.signIn.unavailable': "Signing in isn't available on this site yet.",
	'account.signIn.password': 'Password',
	'account.signIn.remember': 'Keep me signed in',
	'account.signIn.emailCode': 'Email me a code',
	'account.signIn.create': 'Create account',
	'account.signIn.passwordRules': '{min} to {max} characters.',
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
	'account.signIn.noAccount': "There's no account with this email yet.",
	'account.signIn.usernameGone':
		'Someone just took that username. Choose another in Account settings.',
	'account.signIn.passwordKept':
		"This email already has an account, so we've signed you in to it. Its password hasn't changed.",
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
	'account.you.copyIdFailed': "Couldn't copy the account ID",
	'account.you.since': 'Since',
	'account.you.sinceDate': 'Since {date}',
	'account.you.signingIn': 'Signing in',
	'account.you.password': 'Password',
	'account.you.type': 'Account type',
	'account.you.typeAdmin': 'Admin, {plan}',
	'account.you.passwordSet': 'Set',
	'account.password.title': 'Set password',
	'account.password.label': 'New password',
	'account.password.rules':
		'Use {min} to {max} characters. Changing your password signs out your other devices. You can always sign in with an emailed code instead.',
	'account.password.saved': 'Your password is set',
	'account.username.title': 'Change username',
	'account.username.label': 'Username',
	'account.username.rules':
		'Use {min} to {max} characters: letters A-Z, digits, dots, dashes or underscores.',
	'account.username.oldKept': 'Nobody else can take your old username for 90 days.',
	'account.username.saved': 'Your username is now {name}',
	'account.changeEmail.title': 'Change email',
	'account.changeEmail.newEmail': 'New email address',
	'account.changeEmail.code': 'Code',
	'account.changeEmail.howItWorks':
		"We'll email a code to your new address. Once it changes, we'll let your old address know.",
	'account.changeEmail.done': 'Your email is now {email}',
	'account.switch.accounts': 'Accounts',
	'account.switch.admin': 'Admin',
	'account.switch.signIn': 'Sign in',
	'account.switch.signInReason':
		'Your games, scripts and settings will follow you to every device.',
	'account.switch.add': 'Add another account',
	'account.switch.addReason': "You'll stay signed in to {name} too.",
	'account.switch.addTitle': 'Add another account?',
	'account.switch.title': 'Switch to {name}?',
	'account.switch.signOutOf': 'Sign out of {name}',
	'account.switch.signOutTitle': 'Sign out of {name}?',
	'account.switch.signOutOfAll': 'Sign out of all',
	'account.switch.next': "You'll switch to {name}, which is still signed in here.",
	'account.switch.leavesGame':
		'{name} will leave this game and its call first. You can rejoin after you switch back.',
	'account.signOut': 'Sign out',
	'account.signedOut': 'Signed out on this device',
	'account.failed': 'Something went wrong',
	'account.loading': 'Loading…',
	'account.privacy.title': 'Terms and Privacy policy',
	'account.privacy.creating': 'To create your account, accept the Terms and Privacy policy.',
	'account.privacy.signIn': 'Before you sign in, accept the Terms and Privacy policy.',
	// Before joining a room without an account (Trevor, 2026-12-25).
	'account.privacy.joinTitle': 'Before you join',
	'account.privacy.guest':
		'You can play without an account. You only have to accept these once on this device.',
	'account.privacy.read': 'Read the Privacy policy',
	'account.privacy.readTerms': 'Read the Terms',
	'account.privacy.accept': 'I’m {age} or over and accept the Terms and Privacy policy',
	'account.privacy.declined': 'You need to accept the Terms and Privacy policy to sign in.',
	'account.identity.title': 'Confirm it’s you',
	'account.identity.why':
		'We ask this before you change your email, password or API keys, or delete your account.',
	'account.identity.declined': 'Nothing was changed.',
	// An admin's second step at sign-in (Trevor, 2026-12-22).
	'account.step.title': 'Second step',
	'account.step.setUpFirst': 'Set up your second step to open the admin pages.',
	'account.step.enterFirst': 'Enter your second step to open the admin pages.',
	'account.step.notSetUp': 'Not set up. Admin pages need it.',
	'account.step.notEntered': 'Not entered on this device yet',
	'account.step.on': 'On, with an authenticator app',
	'account.step.setUp': 'Set up',
	'account.step.enter': 'Enter code',
	'account.step.replace': 'Set up a new app',
	'account.step.enterText': 'Enter the code shown in your authenticator app.',
	'account.step.enterBackup': 'Enter one of your backup codes. Each code works once.',
	'account.step.code': 'Code from the app',
	'account.step.backupCode': 'Backup code',
	'account.step.useBackup': 'Use a backup code',
	'account.step.useApp': 'Use the app',
	'account.step.scan':
		'Scan this with an authenticator app, or copy the key into it. Then enter the code it shows.',
	'account.step.qr': 'QR code for your authenticator app',
	'account.step.copyKey': 'Copy key',
	'account.step.keyCopied': 'Key copied',
	'account.step.copyFailed': "Couldn't copy",
	'account.step.codesTitle': 'Your backup codes',
	'account.step.codesText':
		"If you lose the app, you can sign in with one of these codes. Each code works once. Keep them somewhere safe, because you won't see them again.",
	'account.step.copyCodes': 'Copy codes',
	'account.step.codesCopied': 'Backup codes copied',
	'account.step.saved': "I've saved them",
	// Asked once, before the first thing for adults; the ages are core/ages.ts's.
	'account.adult.title': 'Are you {age} or over?',
	'account.adult.publicGames':
		"In public games you play with people you don't know, so they're for adults only.",
	'account.adult.storytellerRating':
		'Anyone can see how players rate you, so this is for adults only.',
	'account.adult.profileLinks':
		"Your links can lead people you don't know to your other accounts, so only adults can show them to everyone. Your friends see them either way.",
	'account.adult.profileFlags':
		"A flag can tell people you don't know something personal about you, so only adults can show flags to everyone. You can show them to friends at any age.",
	'account.adult.callHost':
		'Running a call on your own computer is for adults, because every player can see its internet address.',
	'account.adult.recording':
		'Being recorded is for adults, because a recording can be downloaded and shared.',
	'account.adult.streaming':
		'Live streams are for adults, because anyone can watch one and what goes out can’t be taken back.',
	'account.adult.forum':
		'You’ll be reading and writing with people you don’t know, so the forum is for adults only.',
	'account.adult.publicRulings':
		"Questions to and from the general public are between people who don't know each other, so they're for adults only.",
	'account.adult.helper':
		"The Helper's AI comes from other companies, and they ask for extra safeguards for anyone younger.",
	'account.adult.pro': "Paying for Pro is a contract, so it's for adults only.",
	'account.adult.accountKeeps': "We'll only ask once. Your answer is saved to your account.",
	'account.adult.deviceKeeps': "We'll only ask once. Your answer is saved on this device.",
	'account.adult.confirm': 'I’m {age} or over',
	'account.adult.row': '{age} or over',
	'account.adult.said': 'Confirmed on {date}',
	'account.adult.notSaid': 'Not confirmed yet',
	// In the Profile, where most rows are seen by others.
	'account.adult.onProfile': '{answer}. Not shown on your profile.',
	'account.adult.takeBackTitle': 'Withdraw your answer?',
	'account.adult.takeBackText':
		"We'll ask you again before anything that's for people {age} or over.",
	'account.offline': "You're offline.",
	'account.firstSync.title': "Add this device's data to your account?",
	'account.firstSync.text': 'Nothing will be deleted from this device or your account.',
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
		"There's no room for more pictures and sounds. New ones will stay on this device only.",
	'account.sync.gameTwice': 'A game was changed on two devices',
	'account.sync.gameTwiceDetail': 'Both versions are in your saved games.',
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
	'account.data.downloadLine': 'Everything in your account, in one file.',
	'account.data.downloadButton': 'Download',
	'account.data.importLine': "Adds what's in a “Download my data” file. Nothing is replaced.",
	'account.data.importButton': 'Import',
	'account.import.title': 'Import data',
	'account.import.text': 'From {file}. Nothing in your account will be replaced.',
	'account.import.add': 'Items to add',
	'account.import.same': 'Already in your account',
	'account.import.skipped': 'Not imported',
	'account.import.notExport': "This isn't a “Download my data” file.",
	'account.import.newer':
		'This file is from a newer version of the app. Refresh the app, then try again.',
	'account.import.done': { one: '{count} item imported', other: '{count} items imported' },
	'account.data.delete': 'Delete account',
	'account.data.deleteLine':
		'Deletes your account, profile scripts, friends, Workshop items and reports, and signs you out on every device. Games and scripts saved on this device will stay.',
	'account.data.workshopGoes': {
		one: 'Your {count} Workshop item will be taken down. Copies people have downloaded will stay on their devices.',
		other:
			'Your {count} Workshop items will be taken down. Copies people have downloaded will stay on their devices.'
	},
	'account.data.workshopHandOver':
		'Your Workshop items will be taken down unless you hand them over to a collaborator here. Copies people have downloaded will stay on their devices.',
	'account.data.confirmTitle': 'Delete your account?',
	'account.data.confirmText':
		"This deletes your account and every script saved to your profile, and signs you out on all your devices. Scripts and games saved on this device will stay. This can't be undone.",
	'account.data.keep': 'Keep my account',
	'account.data.deleted': 'Your account and all its data have been deleted',

	'account.api.offline': "You're offline. Your account will be back when you reconnect.",
	'account.api.unreachable': "Couldn't reach the server. Try again.",
	'account.api.httpStatus': 'The server returned an error (HTTP {status}).',

	'account.scripts.title': 'Your scripts',
	'account.scripts.loadFailed': "Couldn't load your scripts: {reason}",
	'account.scripts.retry': 'Try again',
	'account.scripts.none': 'No scripts yet. Scripts you add on the Scripts page are saved here.',
	'account.scripts.untitled': 'Untitled script',
	'account.scripts.dialogTitle': 'Script',
	'account.scripts.online': 'Online',
	'account.scripts.localCopy': 'Local copy',
	'account.scripts.keptAs': 'Kept as',
	'account.scripts.keptOnline': 'Online: updates with its online version',
	'account.scripts.onlineVersion': 'Online version',
	'account.scripts.cameFrom': 'Came from',
	'account.scripts.newerVersion': 'Newer version',
	'account.scripts.version': 'Version {version}',
	'account.scripts.linkChanged': 'The link has changed',
	'account.scripts.latest': 'This is the latest version.',
	'account.scripts.updated': 'Updated to the latest version.',
	'account.scripts.unlinked':
		"This is now a local copy. It won't update from the online version any more.",
	'account.scripts.unknownCharacters':
		"This app doesn't recognise any of the characters in this script.",
	'account.scripts.notAScript': 'The online version is no longer a script.',
	'account.scripts.onlineUnknownCharacters':
		"This app doesn't recognise any of the characters in the online version.",
	'account.scripts.nowCurrent': '{name} is now the current script',
	'account.scripts.removed': '{name} was removed from your profile',
	'account.scripts.remove': 'Remove',
	'account.scripts.unlink': 'Unlink',
	'account.scripts.update': 'Update',
	'account.scripts.check': 'Check for update',
	'account.scripts.use': 'Use',

	// Admins' Accounts page (plan S27).
	'account.admin.title': 'Accounts',
	'account.admin.listFailed': "Couldn't load the accounts",
	'account.admin.actionFailed': "Couldn't change the account",
	'account.loadFailed': "This page didn't load. Check your connection, then try again.",
	'account.admin.adminsOnly': 'Only admins can see accounts.',
	'account.admin.devices': 'Signed-in devices',
	'account.admin.lastUsed': 'Last used',
	'account.admin.typeColumn': 'Type',
	'account.admin.devicesColumn': 'Devices',
	'account.admin.signOut': 'Sign out everywhere',
	'account.admin.signOutTitle': 'Sign out every device?',
	'account.admin.signOutText':
		"This signs {email} out on every device. They'll need a new code to sign in again.",
	'account.admin.reports': 'Reports about them',
	'account.admin.acts': 'What admins did',
	'account.admin.newest': 'Newest {date}',
	'account.admin.onDevices': { one: 'On {count} device now', other: 'On {count} devices now' },
	'account.admin.all': 'All',
	'account.admin.givenPro': 'Given Pro',
	'account.admin.givenFor': 'Given for {reason}',
	'account.admin.givePro': 'Give Pro',
	'account.admin.giveTo': { one: 'Give {count} person Pro', other: 'Give {count} people Pro' },
	'account.admin.gave': { one: '{count} person has Pro', other: '{count} people have Pro' },
	'account.admin.givenDays.days30': '1 month',
	'account.admin.givenDays.days90': '3 months',
	'account.admin.givenDays.days365': '1 year',
	'account.admin.givenDays.always': 'No end',
	'account.admin.thanks': 'What it thanks them for',
	'account.admin.thanksHow': 'They can read this. Leave out anything private.',
	'account.admin.person': '{username}, {email}',
	'account.admin.people': 'People',
	'account.admin.findPeople': 'Find people',
	'account.admin.addPeople': 'Add people',
	'account.admin.endsDiffer': 'Different end dates',
	'account.admin.proTo': 'Who gets it',
	'account.admin.proTo.people': 'People',
	'account.admin.proTo.group': 'A player group',
	'account.admin.groupCode': 'The group’s join code',
	'account.admin.groupFacts': 'Owner: {owner}. Members: {members}',
	'account.admin.groupAsk': 'Its owner can read you the code, or send its link.',
	'account.admin.licenses': 'Licenses',
	'account.admin.licensesHow': 'The group’s owner chooses who has one.',
	'account.admin.licensesHeld': '{held} of {count} in use. {howLong}',
	'account.admin.givenDays.keep': 'As now',
	'account.admin.giveLicenses': { one: 'Give {count} license', other: 'Give {count} licenses' },
	'account.admin.changeLicenses': 'Change',
	'account.admin.takeGroupTitle': 'Take back all the licenses of {name}?',
	'account.admin.takeAll': 'Take all back',
	'account.admin.takeFrom': 'Take Pro back from {name}',
	'account.admin.takeTitle': {
		one: 'Take Pro back from {count} person?',
		other: 'Take Pro back from {count} people?'
	},

	// What admins decided, for the person to read (NoticeDialog.svelte).
	'account.suspended.until': 'Suspended until {date}.',
	'account.suspended.noEnd': 'Suspended with no end date.',
	'account.notice.what': 'What happened',
	'account.notice.reported': 'Someone reported this.',
	'account.notice.found': 'We found this ourselves.',
	'account.notice.person':
		"A person made this decision. If you think we got it wrong, write to us and we'll look at it again.",
	'account.notice.again': 'Write to us',
	'account.notice.ok': 'Done',
	'account.notice.suspend': 'Your account is suspended',
	'account.notice.suspendText':
		"While you're suspended, you can’t send messages to other accounts, ask for or answer rulings, join calls, list or join public games, write in a public game’s chat, post in the forum or the Workshop, or put pictures online for Tabletop Simulator. You can still play on this device, and download or delete your account.",
	'account.notice.lift': 'Your account is no longer suspended',
	'account.notice.liftText':
		'You can send messages, ask for and answer rulings, join calls, use Public games, post in the forum and the Workshop, and put pictures online for Tabletop Simulator again.',
	'account.notice.clear-profile': 'We cleared your profile',
	'account.notice.clear-profileText':
		'Your picture, pronouns, tag-line, details, links, flags and any name on the Credits page are gone. You can add new ones.',
	'account.notice.remove-username': 'We removed your username',
	'account.notice.remove-usernameText': 'You can choose another one on your Account page.',
	'account.notice.delete-message': 'We deleted something you wrote',
	'account.notice.delete-messageText': 'Nobody can see it any more.',
	'account.notice.delete-recording': 'We deleted a recording of yours',
	'account.notice.end-stream': 'We ended your stream',
	'account.notice.end-streamText': 'The game itself goes on.',
	'account.notice.delete-post': 'We deleted something you wrote in the forum',
	'account.notice.delete-postText': "Nobody can see it now. Other people's replies will stay.",
	'account.notice.put-back': 'What you wrote in the forum is back',
	'account.notice.put-backText':
		'People reported it, so it was hidden. An admin looked at it and found nothing that breaks our rules, and everyone in the forum can see it again.',
	'account.notice.hidden': 'Something you wrote in the forum is hidden',
	'account.notice.hiddenText':
		'{count} people reported it, so only you and the admins see it for now. An admin will look at it and decide whether it comes back, and you will hear what they decide. Write to us if there is something they should know.',
	'account.notice.delete-recordingText':
		"Nobody who was in it can play it in the app any more. If you downloaded a copy, please delete it and don't share it.",
	'account.notice.end-listing': 'We took your game off Public games',
	'account.notice.end-listingText': 'The game itself will continue.',
	'account.notice.close-room': 'We closed your room',
	'account.notice.close-roomText': 'The game has ended for everyone who was in it.',
	'account.notice.give-pro': 'You have Pro, on us',
	'account.notice.give-proText':
		'Everyone in your games gets HD, and you have {size} for your Workshop items, pictures and sounds. There is nothing to pay.',
	'account.notice.give-proGroup': 'You have Pro from {group}',
	'account.notice.give-proGroupHow':
		'The group’s owner and our admins can see that you have it. You can give it back on the group’s page.',
	'account.notice.take-proGroup': 'Your Pro from {group} has ended',
	'account.notice.trialEnds': 'Your free trial ends soon',
	'account.notice.trialEndsText':
		'From {date}, Pro is {price} a month before tax. If you don’t want to pay, cancel before then.',
	'account.notice.trialUsed': 'Your free trial has ended',
	'account.notice.trialUsedText':
		'This card or email address has already had a free trial. Your card wasn’t charged, and you can still get Pro on the Plans page.',
	'account.notice.give-proShared': '{name} added you to their Pro plan',
	'account.notice.give-proSharedHow':
		'You have it for as long as {name} pays for the plan and keeps you on it. You can leave it on your Account page.',
	'account.notice.take-proShared': 'You’re not on {name}’s Pro plan any more',
	'account.notice.give-proGift': '{name} gave you Pro',
	'account.notice.take-proGift': 'The Pro from {name} has ended',
	'account.notice.give-proSupport': 'Thank you for supporting us',
	'account.notice.take-proSupport': 'The Pro you got for supporting us has ended',
	'account.notice.giftUntil': '{length}, until {date}',
	'account.notice.giftWaits': '{length}, starting when the Pro you have now ends',
	'account.notice.thanks': 'Thank you for',
	'account.notice.howLong': 'How long',
	'account.notice.take-pro': 'The Pro we gave you has ended',
	'account.notice.take-proText':
		'Your files stay. If you pay for a plan yourself, it continues as before.',
	'account.notice.rename-group': 'We renamed your group',
	'account.notice.rename-groupText': 'Everyone in it will see the new name.',
	'account.notice.delete-group': 'We deleted your group',
	'account.notice.delete-groupText': 'Its chat and polls were deleted for everyone who was in it.',
	'account.notice.pictureHeld': 'Other people can’t see a picture of yours',
	'account.notice.pictureHeldText':
		'Our automatic check thinks your profile picture might be sexual, which our terms don’t allow. A program decided this, and it can be wrong. Open your profile to remove the picture or ask an admin.',
	'account.notice.pictureHeldItemText':
		'Our automatic check thinks a picture on {item} might be sexual, which our terms don’t allow. A program decided this, and it can be wrong. Publish a new version to remove the picture or ask an admin.',
	'account.notice.pictureHeldTableText':
		'Our automatic check thinks a picture you put online for Tabletop Simulator might be sexual, which our terms don’t allow. A program decided this, and it can be wrong. Download the game again to use a plain icon or ask an admin.',
	'account.notice.pictureRemoved': 'An admin removed a picture of yours',
	'account.notice.pictureRemovedTableText':
		'An admin looked at a picture from one of your Tabletop Simulator tables, and removed it because it breaks our terms. Nobody can load it now. If you think that’s wrong, write to us.',
	'account.notice.pictureRemovedText':
		'An admin looked at a picture of yours, and removed it because it breaks our terms. Nobody can see it now. If you think that’s wrong, write to us.',
	'account.notice.groupClosed': 'A group you were in was closed',
	'account.notice.groupClosedText': '{name} was closed, and its chat and polls were deleted.',
	'account.notice.reportActed': 'We acted on your report',
	'account.notice.reportActedText':
		'What you told us about in report #{id} broke our rules, and we dealt with it on {date}. We don’t say what we did about someone else’s account. Thank you for telling us.',
	'account.notice.reportNothing': 'We looked at your report',
	'account.notice.reportNothingText':
		'We looked at report #{id} on {date} and didn’t find anything that breaks our rules. Write to us if there’s more we should know.'
} as const;
