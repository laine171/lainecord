/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getBounds, getPosition, itemAt, ROOM_H, ROOM_W } from "./drawRoom";
import { getSeat, ITEMS, Room } from "./room";

/*
 * Where people can stand in a room. Furniture takes up floor space, so nobody stands inside of it,
 * and things with a seat can be sat or lain on.
 */

export interface Point {
    x: number;
    y: number;
}

export interface SeatSpot extends Point {
    item: number;
    lift: number;
    lie: boolean;
    facing: number;
}

export const FLOOR = { left: 40, right: ROOM_W - 40, top: 305, bottom: ROOM_H - 30 };
/** Feet are about this wide and deep */
const FOOT_X = 12, FOOT_Y = 5;

const sizeOf = (y: number) => 0.86 + y / 35 * 0.22;

/**
 * The floor a piece of furniture takes up, and the floor behind it where somebody would be hidden by it.
 * Rugs and things on walls take none
 */
export function getFootprint(room: Room, index: number) {
    const item = room.items[index];
    if (!item || ITEMS[item.type]?.kind !== "floor") return null;
    const pos = getPosition(item), size = sizeOf(item.y), b = getBounds(item);
    const half = b.w / 2 * size * 0.86, center = pos.x + (b.x + b.w / 2) * size * (item.flip ? -1 : 1);
    // Standing anywhere behind it, up to as far back as it is tall, puts somebody out of sight
    const behind = Math.max(24 * size, Math.min(b.h * size, 140));
    return { left: center - half, right: center + half, top: pos.y - behind, bottom: pos.y + 6 };
}

export const clampToFloor = (p: Point): Point => ({
    x: Math.max(FLOOR.left, Math.min(FLOOR.right, Number.isFinite(p.x) ? p.x : ROOM_W / 2)),
    y: Math.max(FLOOR.top, Math.min(FLOOR.bottom, Number.isFinite(p.y) ? p.y : 400))
});

export function isFree(room: Room, p: Point) {
    if (p.x < FLOOR.left || p.x > FLOOR.right || p.y < FLOOR.top || p.y > FLOOR.bottom) return false;
    return room.items.every((_, i) => {
        const f = getFootprint(room, i);
        return !f || p.x + FOOT_X < f.left || p.x - FOOT_X > f.right || p.y + FOOT_Y < f.top || p.y - FOOT_Y > f.bottom;
    });
}

/** The closest place to stand, for clicks on furniture and rooms that changed */
export function getFreeSpot(room: Room, p: Point): Point {
    const start = clampToFloor(p);
    if (isFree(room, start)) return start;
    for (let r = 8; r < 700; r += 8) for (let a = 0; a < 24; a++) {
        const q = { x: start.x + Math.cos(a / 12 * Math.PI) * r, y: start.y + Math.sin(a / 12 * Math.PI) * r * 0.5 };
        if (isFree(room, q)) return q;
    }
    return start;
}

/** As far towards there as possible, sliding along furniture */
export function step(room: Room, from: Point, to: Point): Point {
    const target = clampToFloor(to);
    if (isFree(room, target)) return target;
    if (isFree(room, { x: target.x, y: from.y })) return { x: target.x, y: from.y };
    if (isFree(room, { x: from.x, y: target.y })) return { x: from.x, y: target.y };
    return from;
}

export function getSeatSpot(room: Room, index: number): SeatSpot | null {
    const item = room.items[index];
    const seat = item && getSeat(item.type);
    if (!seat) return null;
    const pos = getPosition(item), size = sizeOf(item.y), dir = item.flip ? -1 : 1;
    return { item: index, x: pos.x + seat.dx * size * dir, y: pos.y + 1, lift: seat.lift * size, lie: !!seat.lie, facing: dir };
}

/** The seat that was clicked, if what was clicked has one */
export function seatAt(room: Room, p: Point) {
    const i = itemAt(room, p.x, p.y);
    return i >= 0 ? getSeatSpot(room, i) : null;
}

/** The closest seat to somebody standing, within reach */
export function nearestSeat(room: Room, p: Point, reach = 90) {
    let best: SeatSpot | null = null, bestDistance = reach;
    room.items.forEach((_, i) => {
        const s = getSeatSpot(room, i);
        const d = s ? Math.hypot(s.x - p.x, (s.y - p.y) * 1.6) : Infinity;
        if (s && d < bestDistance) {
            best = s;
            bestDistance = d;
        }
    });
    return best as SeatSpot | null;
}

/** The pose for somebody on a seat */
export const seatPose = (s: SeatSpot | null) => s ? { sitting: !s.lie, sleeping: s.lie, facing: s.lie ? s.facing : 1 } : {};
