/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { COLORS } from "../avatar/options";

export type Kind = "floor" | "rug" | "wall" | "ceiling";

/** The order is part of the code, so only add to the end */
export const ITEMS = [
    { id: "bed", label: "Bed", kind: "floor" },
    { id: "sofa", label: "Sofa", kind: "floor" },
    { id: "armchair", label: "Armchair", kind: "floor" },
    { id: "desk", label: "Desk", kind: "floor" },
    { id: "books", label: "Bookshelf", kind: "floor" },
    { id: "tv", label: "TV", kind: "floor" },
    { id: "lamp", label: "Lamp", kind: "floor" },
    { id: "plant", label: "Plant", kind: "floor" },
    { id: "cactus", label: "Cactus", kind: "floor" },
    { id: "beanbag", label: "Beanbag", kind: "floor" },
    { id: "table", label: "Table", kind: "floor" },
    { id: "arcade", label: "Arcade", kind: "floor" },
    { id: "guitar", label: "Guitar", kind: "floor" },
    { id: "fish", label: "Fish tank", kind: "floor" },
    { id: "gift", label: "Present", kind: "floor" },
    { id: "fireplace", label: "Fireplace", kind: "floor" },
    { id: "roundRug", label: "Round rug", kind: "rug" },
    { id: "rug", label: "Rug", kind: "rug" },
    { id: "heartRug", label: "Heart rug", kind: "rug" },
    { id: "window", label: "Window", kind: "wall" },
    { id: "posterHeart", label: "Heart poster", kind: "wall" },
    { id: "posterStar", label: "Star poster", kind: "wall" },
    { id: "posterMusic", label: "Music poster", kind: "wall" },
    { id: "clock", label: "Clock", kind: "wall" },
    { id: "neonHeart", label: "Neon heart", kind: "wall" },
    { id: "neonBolt", label: "Neon bolt", kind: "wall" },
    { id: "wallShelf", label: "Wall shelf", kind: "wall" },
    { id: "mirror", label: "Mirror", kind: "wall" },
    { id: "lights", label: "String lights", kind: "ceiling" },
    { id: "disco", label: "Disco ball", kind: "ceiling" },
    { id: "trophy", label: "Trophy", kind: "floor" },
    { id: "throne", label: "Throne", kind: "floor" }
] as const satisfies { id: string; label: string; kind: Kind; }[];

export type ItemId = typeof ITEMS[number]["id"];

export interface Placed {
    type: number;
    /** 0 to 35 */
    x: number;
    y: number;
    color: number;
    flip: boolean;
}

export interface Room {
    wall: number;
    floor: number;
    light: number;
    items: Placed[];
}

export const FLOORS = ["Wood", "Dark wood", "Carpet", "Tiles", "Grass", "Clouds"];
export const LIGHTS = ["Day", "Evening", "Pink", "Blue", "Night"];
export const MAX_ITEMS = 24;
const GRID = 36;

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const PREFIX = "laineroom:";
const CODE = /laineroom:([0-9a-z]{5,140})(?![0-9a-z])/i;

function checksum(digits: string) {
    let a = 7, b = 13;
    for (const c of digits) {
        a = (a * 31 + DIGITS.indexOf(c)) % 1291;
        b = (b * 17 + a) % 1283;
    }
    return DIGITS[a % 36] + DIGITS[b % 36];
}

export function encodeRoom({ wall, floor, light, items }: Room) {
    // Color and direction share one character each, so colors above 17 can't exist
    const digits = [wall, floor, light].map(n => DIGITS[n]).join("") + items.slice(0, MAX_ITEMS).map(i => DIGITS[i.type] + DIGITS[i.x] + DIGITS[i.y] + DIGITS[i.color + (i.flip ? 18 : 0)]).join("");
    return PREFIX + digits + checksum(digits);
}

/** Codes come from other people. Anything that isn't exactly right counts as none */
export function decodeRoom(code: string): Room | null {
    const m = typeof code === "string" && code.length < 4000 ? CODE.exec(code) : null;
    if (!m) return null;
    const all = m[1].toLowerCase();
    const digits = all.slice(0, -2);
    if (checksum(digits) !== all.slice(-2) || (digits.length - 3) % 4 || digits.length > 3 + MAX_ITEMS * 4) return null;
    const n = (i: number) => DIGITS.indexOf(digits[i]);
    const [wall, floor, light] = [n(0), n(1), n(2)];
    if (wall >= COLORS.length || floor >= FLOORS.length || light >= LIGHTS.length) return null;
    const items: Placed[] = [];
    for (let i = 3; i < digits.length; i += 4) {
        const item = { type: n(i), x: n(i + 1), y: n(i + 2), color: n(i + 3) % 18, flip: n(i + 3) >= 18 };
        if (item.type >= ITEMS.length) return null;
        items.push(item);
    }
    return { wall, floor, light, items };
}

export function findRoomCode(text: unknown) {
    if (typeof text !== "string") return null;
    const room = decodeRoom(text);
    return room ? encodeRoom(room) : null;
}

export const DEFAULT_ROOM: Room = {
    wall: 17, floor: 0, light: 0, items: [
        { type: 16, x: 18, y: 18, color: 16, flip: false },
        { type: 19, x: 8, y: 14, color: 7, flip: false },
        { type: 0, x: 6, y: 6, color: 16, flip: false },
        { type: 6, x: 13, y: 2, color: 5, flip: false },
        { type: 7, x: 31, y: 5, color: 11, flip: false },
        { type: 20, x: 22, y: 12, color: 8, flip: false }
    ]
};

export const clampGrid = (n: number) => Math.max(0, Math.min(GRID - 1, Math.round(n) || 0));
