/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { parseTheme } from "@api/GlassThemes/share";

import { findGame, Game } from "../chatGames/game";
import { decode, findCode } from "../lobby/avatar/options";
import { decodeRoom, findRoomCode, Room } from "../lobby/room/room";

export type Found =
    | { kind: "avatar"; code: string; }
    | { kind: "room"; room: Room; }
    | { kind: "theme"; code: string; }
    | { kind: "game"; game: Game; };

const THEME = /LAINE1-[A-Za-z0-9+/]{8,260}/;
const ALL = /(?:lainecord:[0-9a-z]+|laineroom2?:[0-9a-z]+|lainegame:[0-9a-z-]+|LAINE1-[A-Za-z0-9+/]+)/gi;
/** What the buttons put in front of a code */
const INTRO = /^(?:my (?:avatar|room|theme):|(?:tic-tac-toe|connect 4|chess|rock paper scissors),? (?:want to play\?|move \d+))?$/i;

/** The first code in a message, and whether there is anything else to read in it */
export function findCard(text: unknown): { found: Found; only: boolean; } | null {
    if (typeof text !== "string" || text.length > 4000 || !/laine(?:cord|room2?|game):|LAINE1-/i.test(text)) return null;
    let found: Found | null = null;
    const game = findGame(text);
    if (game) found = { kind: "game", game };
    const avatar = !found && findCode(text);
    if (avatar && decode(avatar)) found = { kind: "avatar", code: avatar };
    const room = !found && findRoomCode(text);
    if (room) found = { kind: "room", room: decodeRoom(room)! };
    const theme = !found && THEME.exec(text)?.[0];
    if (theme && parseTheme(theme)) found = { kind: "theme", code: theme };
    if (!found) return null;
    return { found, only: INTRO.test(text.replace(ALL, "").trim()) };
}
