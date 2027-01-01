# What the licence covers

The Midnight Saloon, tools for running and playing social deduction games.
Copyright (C) 2026 The Midnight Saloon contributors

This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License, version 3 only, as published by the Free Software Foundation. The full text is in [LICENSE](LICENSE).

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.

SPDX-License-Identifier: AGPL-3.0-only

The licence starts with the commit that added this file. Earlier versions in this repository's history were published without a licence, and none is given for them.

The licence covers what the contributors made: the code, the tests, the documentation, and our own games, characters, rules data, wording and artwork, apart from what is listed below. If anything here belongs to you and isn't listed, write to support@themidnightsaloon.com.

## Not covered: Blood on the Clocktower

Blood on the Clocktower belongs to Steven Medway and The Pandemonium Institute. This project isn't affiliated with them, and nothing here gives you any right to their work. None of their characters, scripts or art comes with this version. What is left is mentions: code comments and tests name some of their characters and link to their wiki. Those names are theirs.

## Not covered: other people's game modes and rules

The files in `src/lib/core/testing/game-modes/` and `src/lib/core/testing/special-rules/`, and the older copies of them in `src/lib/core/modes/kept-files/`, describe modes and rules other people invented. The names and rules text are theirs, and each file's `sources` says whose.

## Not covered: our name and logo

The licence gives no right to use the names "The Midnight Saloon", "Midnight Saloon" and "Wildheart", or the logo and app icons (section 7(e) of the licence, for trademarks). The drawings in `src/lib/core/logo/logo-art.ts`, `src/lib/assets/favicon.svg`, `static/icons/`, `scripts/lib/app-icons.mark`, `worker/picture-check/samples/` and `programs/app/native/android/src/main/res/drawable/moon.xml` are all rights reserved. You may copy them only as part of an unchanged copy of this project, or a fork you use to send us a change.

If you run or share a changed version, give it your own name and icons. They are all set in `src/lib/core/brand.ts`, and [docs/RENAME.md](docs/RENAME.md) has the steps. You may always say truthfully that yours is based on this project.

## Not covered: the Windows and Apple logos

The Downloads page marks each file with the logo of the system it is for (`src/lib/features/downloads/SystemIcon.svelte`, `src/lib/assets/windows-logo.svg`). They are trademarks of Microsoft and Apple. This project isn't affiliated with either.

## Not covered: what people make with the app

Games, scripts, characters, pictures, sounds and anything else people make or publish in the Workshop belong to whoever made them, under the terms they choose. Using the app doesn't put your work under this licence.

## Included under their own licences

These are other people's work, kept under the licence each came with:

| What                                                                                                                               | Where                                                     | Licence                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Noto Emoji, by Google, some recoloured                                                                                             | `static/data/icons/`                                      | [Apache 2.0](static/licences/noto-emoji.txt)                                                     |
| Phosphor Icons                                                                                                                     | `src/lib/ui/icons/generated/`, `worker/status/icons.ts`   | [MIT](static/licences/phosphor-icons.txt)                                                        |
| flag-icons, by Panayiotis Lipiridis                                                                                                | `static/data/flags/`                                      | [MIT](static/licences/country-flags.txt); Sark's flag is public domain                           |
| Moonshine Tiny, by Moonshine AI                                                                                                    | `static/captions/`                                        | [MIT](static/licences/captions.txt)                                                              |
| MediaPipe Selfie Segmentation, by Google                                                                                           | `static/blur/`                                            | [Apache 2.0](static/licences/background-blur.txt)                                                |
| NSFWJS and its model, by Infinite Red                                                                                              | `worker/picture-check/model/`                             | [MIT and Apache 2.0](static/licences/picture-check.txt)                                          |
| Tux, the Linux penguin, by Larry Ewing with The GIMP, [redrawn by Garrett LeSage and IFo Hancroft](https://github.com/garrett/Tux) | `src/lib/assets/tux.webp`                                 | CC0; Larry Ewing [asks to be credited](https://kernel.org/doc/Documentation/images/COPYING-logo) |
| Fabric Leather 01, by [Rob Tuytel, Poly Haven](https://polyhaven.com/a/fabric_leather_01), cropped and made grey                   | `src/lib/ui/themes/ledger/leather.webp`                   | [CC0](https://polyhaven.com/license)                                                             |
| Simplex noise, by Ian McEwan and Stefan Gustavson                                                                                  | `src/lib/features/board/moving/gl/noise.ts`               | [MIT](static/licences/background-noise.txt)                                                      |
| LibriSpeech, reader 1272                                                                                                           | `e2e/sounds/`                                             | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                                        |
| Rules template, adapted from the Board&Dice Code of Conduct                                                                        | `src/lib/i18n/messages/en/join-rules.ts`                  | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                                        |
| Rules templates, based on the Geek Feminism Community Anti-Harassment Policy                                                       | `src/lib/i18n/messages/en/join-rules.ts`                  | CC0                                                                                              |
| Words from WordNet, by Princeton University                                                                                        | `src/lib/core/testing/word-games/`, `scripts/word-lists/` | [WordNet licence](static/licences/wordnet.txt)                                                   |
| Facts from Wikidata                                                                                                                | `src/lib/core/testing/word-games/`, `scripts/word-lists/` | CC0                                                                                              |

Libraries and fonts aren't kept in this repository, and each comes under its own licence. The app's Credits page lists the ones inside the website and the apps, with their licences (`src/lib/features/about/libraries/`, written by `npm run licences`). The server's are in `package.json` and `worker/voice/container/requirements.txt`.
