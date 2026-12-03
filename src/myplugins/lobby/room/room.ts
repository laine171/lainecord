/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { COLORS } from "../avatar/options";

export type Kind = "floor" | "rug" | "wall" | "ceiling";
/** Who it is made for: male, female or anyone */
export type Style = "m" | "f" | "u";

/** Where somebody sits or lies on it, from where it stands. Lift is how far up the seat is */
export interface Seat {
    dx: number;
    lift: number;
    lie?: boolean;
}

/** The order is part of the code, so only add to the end */
export const ITEMS = [
    { id: "bed", label: "Bed", kind: "floor", style: "u", seat: { dx: -10, lift: 34, lie: true } },
    { id: "sofa", label: "Sofa", kind: "floor", style: "u", seat: { dx: 0, lift: 30 } },
    { id: "armchair", label: "Armchair", kind: "floor", style: "u", seat: { dx: 0, lift: 30 } },
    { id: "desk", label: "Desk", kind: "floor", style: "u" },
    { id: "books", label: "Bookshelf", kind: "floor", style: "u" },
    { id: "tv", label: "TV", kind: "floor", style: "u" },
    { id: "lamp", label: "Lamp", kind: "floor", style: "u" },
    { id: "plant", label: "Plant", kind: "floor", style: "u" },
    { id: "cactus", label: "Cactus", kind: "floor", style: "u" },
    { id: "beanbag", label: "Beanbag", kind: "floor", style: "u", seat: { dx: 0, lift: 20 } },
    { id: "table", label: "Table", kind: "floor", style: "u" },
    { id: "arcade", label: "Arcade", kind: "floor", style: "m" },
    { id: "guitar", label: "Guitar", kind: "floor", style: "u" },
    { id: "fish", label: "Fish tank", kind: "floor", style: "u" },
    { id: "gift", label: "Present", kind: "floor", style: "u" },
    { id: "fireplace", label: "Fireplace", kind: "floor", style: "u" },
    { id: "roundRug", label: "Round rug", kind: "rug", style: "u" },
    { id: "rug", label: "Rug", kind: "rug", style: "u" },
    { id: "heartRug", label: "Heart rug", kind: "rug", style: "f" },
    { id: "window", label: "Window", kind: "wall", style: "u" },
    { id: "posterHeart", label: "Heart poster", kind: "wall", style: "f" },
    { id: "posterStar", label: "Star poster", kind: "wall", style: "u" },
    { id: "posterMusic", label: "Music poster", kind: "wall", style: "u" },
    { id: "clock", label: "Clock", kind: "wall", style: "u" },
    { id: "neonHeart", label: "Neon heart", kind: "wall", style: "f" },
    { id: "neonBolt", label: "Neon bolt", kind: "wall", style: "m" },
    { id: "wallShelf", label: "Wall shelf", kind: "wall", style: "u" },
    { id: "mirror", label: "Mirror", kind: "wall", style: "f" },
    { id: "lights", label: "String lights", kind: "ceiling", style: "u" },
    { id: "disco", label: "Disco ball", kind: "ceiling", style: "u" },
    { id: "trophy", label: "Trophy", kind: "floor", style: "u" },
    { id: "throne", label: "Throne", kind: "floor", style: "u", seat: { dx: 0, lift: 38 } },
    { id: "gamingChair", label: "Gaming chair", kind: "floor", style: "m", seat: { dx: 0, lift: 34 } },
    { id: "gamingPc", label: "Gaming PC", kind: "floor", style: "m" },
    { id: "dumbbells", label: "Dumbbells", kind: "floor", style: "m" },
    { id: "punchingBag", label: "Punching bag", kind: "floor", style: "m" },
    { id: "drums", label: "Drum kit", kind: "floor", style: "m" },
    { id: "miniFridge", label: "Mini fridge", kind: "floor", style: "m" },
    { id: "canopyBed", label: "Canopy bed", kind: "floor", style: "f", seat: { dx: -10, lift: 36, lie: true } },
    { id: "vanity", label: "Vanity", kind: "floor", style: "f" },
    { id: "teddy", label: "Teddy bear", kind: "floor", style: "f" },
    { id: "heartChair", label: "Heart chair", kind: "floor", style: "f", seat: { dx: 0, lift: 30 } },
    { id: "vase", label: "Flower vase", kind: "floor", style: "f" },
    { id: "floorMirror", label: "Floor mirror", kind: "floor", style: "f" },
    { id: "candles", label: "Candles", kind: "floor", style: "f" },
    { id: "singleBed", label: "Single bed", kind: "floor", style: "u", seat: { dx: -6, lift: 30, lie: true } },
    { id: "wardrobe", label: "Wardrobe", kind: "floor", style: "u" },
    { id: "dresser", label: "Dresser", kind: "floor", style: "u" },
    { id: "sideTable", label: "Side table", kind: "floor", style: "u" },
    { id: "chair", label: "Wooden chair", kind: "floor", style: "u", seat: { dx: 0, lift: 30 } },
    { id: "stool", label: "Stool", kind: "floor", style: "u", seat: { dx: 0, lift: 28 } },
    { id: "bench", label: "Bench", kind: "floor", style: "u", seat: { dx: 0, lift: 24 } },
    { id: "catTree", label: "Cat tree", kind: "floor", style: "u" },
    { id: "petBed", label: "Pet bed", kind: "floor", style: "u" },
    { id: "piano", label: "Piano", kind: "floor", style: "u" },
    { id: "easel", label: "Easel", kind: "floor", style: "u" },
    { id: "recordPlayer", label: "Record player", kind: "floor", style: "u" },
    { id: "lavaLamp", label: "Lava lamp", kind: "floor", style: "u" },
    { id: "cushion", label: "Floor cushion", kind: "floor", style: "u", seat: { dx: 0, lift: 10 } },
    { id: "xmasTree", label: "Christmas tree", kind: "floor", style: "u" },
    { id: "gamePoster", label: "Game poster", kind: "wall", style: "m" },
    { id: "pennant", label: "Pennant", kind: "wall", style: "m" },
    { id: "hoop", label: "Basketball hoop", kind: "wall", style: "m" },
    { id: "wallTv", label: "Wall TV", kind: "wall", style: "m" },
    { id: "butterflies", label: "Butterflies", kind: "wall", style: "f" },
    { id: "bow", label: "Bow", kind: "wall", style: "f" },
    { id: "wreath", label: "Flower wreath", kind: "wall", style: "f" },
    { id: "photos", label: "Photos", kind: "wall", style: "u" },
    { id: "moonLamp", label: "Moon lamp", kind: "wall", style: "u" },
    { id: "plantShelf", label: "Plant shelf", kind: "wall", style: "u" },
    { id: "corkboard", label: "Pin board", kind: "wall", style: "u" },
    { id: "starDecals", label: "Glow stars", kind: "wall", style: "u" },
    { id: "checkRug", label: "Checkered rug", kind: "rug", style: "u" },
    { id: "fluffyRug", label: "Fluffy rug", kind: "rug", style: "f" },
    { id: "gamerMat", label: "Gamer mat", kind: "rug", style: "m" },
    { id: "lanterns", label: "Paper lanterns", kind: "ceiling", style: "u" },
    { id: "fan", label: "Ceiling fan", kind: "ceiling", style: "u" },
    { id: "chandelier", label: "Chandelier", kind: "ceiling", style: "f" }
] as const satisfies { id: string; label: string; kind: Kind; style: Style; seat?: Seat; }[];

export const getSeat = (type: number): Seat | null => (ITEMS[type] as { seat?: Seat; })?.seat ?? null;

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
    /** A pattern on the wall. Missing in older codes */
    pattern?: number;
    items: Placed[];
}

export const FLOORS = ["Wood", "Dark wood", "Carpet", "Tiles", "Grass", "Clouds", "Marble", "Checkered", "Pink carpet", "Concrete", "Light wood"];
export const LIGHTS = ["Day", "Evening", "Pink", "Blue", "Night"];
export const PATTERNS = ["Plain", "Stripes", "Dots", "Hearts", "Stars", "Checks", "Bricks", "Wood panels", "Clouds"];
export const MAX_ITEMS = 32;
/** What older versions can read */
const OLD_ITEMS = 24;
const GRID = 36;

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const PREFIX = "laineroom:";
const PREFIX2 = "laineroom2:";
const CODE = /laineroom(2?):([0-9a-z]{5,200})(?![0-9a-z])/i;

function checksum(digits: string) {
    let a = 7, b = 13;
    for (const c of digits) {
        a = (a * 31 + DIGITS.indexOf(c)) % 1291;
        b = (b * 17 + a) % 1283;
    }
    return DIGITS[a % 36] + DIGITS[b % 36];
}

const colorDigit = (i: Placed) => DIGITS[i.color + (i.flip ? 18 : 0)];

/** Rooms that older versions understand keep the old code, so friends who haven't updated still see them */
export function encodeRoom({ wall, floor, light, pattern = 0, items }: Room) {
    const list = items.slice(0, MAX_ITEMS);
    const old = !pattern && floor < 6 && list.length <= OLD_ITEMS && list.every(i => i.type < 36);
    // Color and direction share one character each, so colors above 17 can't exist
    const digits = old
        ? [wall, floor, light].map(n => DIGITS[n]).join("") + list.map(i => DIGITS[i.type] + DIGITS[i.x] + DIGITS[i.y] + colorDigit(i)).join("")
        : [wall, floor, light, pattern].map(n => DIGITS[n]).join("") + list.map(i => DIGITS[Math.floor(i.type / 36)] + DIGITS[i.type % 36] + DIGITS[i.x] + DIGITS[i.y] + colorDigit(i)).join("");
    return (old ? PREFIX : PREFIX2) + digits + checksum(digits);
}

/** Codes come from other people. Anything that isn't exactly right counts as none */
export function decodeRoom(code: string): Room | null {
    const m = typeof code === "string" && code.length < 4000 ? CODE.exec(code) : null;
    if (!m) return null;
    const v2 = m[1] === "2";
    const all = m[2].toLowerCase();
    const digits = all.slice(0, -2);
    const head = v2 ? 4 : 3, size = v2 ? 5 : 4;
    if (checksum(digits) !== all.slice(-2) || (digits.length - head) % size || digits.length > head + (v2 ? MAX_ITEMS : OLD_ITEMS) * size) return null;
    const n = (i: number) => DIGITS.indexOf(digits[i]);
    const [wall, floor, light] = [n(0), n(1), n(2)];
    const pattern = v2 ? n(3) : 0;
    if (wall >= COLORS.length || floor >= FLOORS.length || light >= LIGHTS.length || pattern >= PATTERNS.length) return null;
    const items: Placed[] = [];
    for (let i = head; i < digits.length; i += size) {
        const type = v2 ? n(i) * 36 + n(i + 1) : n(i), at = v2 ? i + 2 : i + 1;
        const item = { type, x: n(at), y: n(at + 1), color: n(at + 2) % 18, flip: n(at + 2) >= 18 };
        if (item.type >= ITEMS.length) return null;
        items.push(item);
    }
    return v2 ? { wall, floor, light, pattern, items } : { wall, floor, light, items };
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
