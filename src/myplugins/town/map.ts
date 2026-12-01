/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { hash } from "../lobby/hash";
import { FINDS } from "./data";
import { PLOTS } from "./save";

export interface Point {
    x: number;
    y: number;
}

export const WIDTH = 2400;
export const HEIGHT = 1700;

export const PLAZA = { x: 1200, y: 850, r: 225 };
export const LAKE = { x: 1960, y: 1270, rx: 330, ry: 225 };
export const DOCK = { x: 1560, y: 1252, w: 190, h: 40 };
export const HOME: Point = { x: 1200, y: 430 };
export const MARKET: Point = { x: 830, y: 700 };
export const BOARD: Point = { x: 1010, y: 640 };
export const ARCADE: Point = { x: 1620, y: 720 };
export const PETS: Point = { x: 830, y: 1060 };
export const FIRE: Point = { x: 1470, y: 1080 };
export const FOREST = { x: 1780, y: 90, w: 560, h: 500 };

/** Where friends live. The door is in the middle of the front */
export const HOUSES: Point[] = [
    { x: 250, y: 380 }, { x: 540, y: 380 }, { x: 250, y: 760 }, { x: 530, y: 760 },
    { x: 250, y: 1150 }, { x: 530, y: 1150 }, { x: 830, y: 1430 }, { x: 1150, y: 1430 }
];

export const PLOT_SPOTS: Point[] = Array.from({ length: PLOTS }, (_, i) => ({ x: 1400 + i % 3 * 86, y: 390 + Math.floor(i / 3) * 78 }));

/** People walk along these. The last number of each is the width */
export const PATHS: { points: Point[]; width: number; }[] = [
    { points: [{ x: 1200, y: 450 }, { x: 1200, y: 520 }, { x: 1200, y: 850 }], width: 66 },
    { points: [{ x: 1200, y: 850 }, { x: 1200, y: 1450 }, { x: 1150, y: 1460 }], width: 62 },
    { points: [{ x: 1200, y: 850 }, { x: 830, y: 800 }, { x: 390, y: 800 }], width: 60 },
    { points: [{ x: 390, y: 420 }, { x: 390, y: 800 }, { x: 390, y: 1190 }], width: 56 },
    { points: [{ x: 250, y: 420 }, { x: 390, y: 420 }, { x: 540, y: 420 }], width: 50 },
    { points: [{ x: 250, y: 800 }, { x: 390, y: 800 }, { x: 530, y: 800 }], width: 50 },
    { points: [{ x: 250, y: 1190 }, { x: 390, y: 1190 }, { x: 530, y: 1190 }], width: 50 },
    { points: [{ x: 1200, y: 850 }, { x: 1620, y: 790 }, { x: 1860, y: 620 }], width: 60 },
    { points: [{ x: 1200, y: 850 }, { x: 1470, y: 1130 }, { x: 1570, y: 1272 }], width: 56 },
    { points: [{ x: 1200, y: 850 }, { x: 830, y: 1110 }, { x: 530, y: 1190 }], width: 52 },
    { points: [{ x: 1200, y: 1450 }, { x: 830, y: 1460 }], width: 52 },
    { points: [{ x: 1200, y: 520 }, { x: 1400, y: 520 }, { x: 1486, y: 520 }], width: 44 }
];

export interface Blocker {
    x: number;
    y: number;
    /** Half of the width and the height */
    rx: number;
    ry: number;
    round?: boolean;
}

const box = (p: Point, w: number, h: number): Blocker => ({ x: p.x, y: p.y - h / 2, rx: w / 2, ry: h / 2 });

export interface Tree extends Point {
    size: number;
    kind: number;
}

const near = (p: Point, q: Point, d: number) => Math.hypot(p.x - q.x, p.y - q.y) < d;

function distanceToLine(p: Point, a: Point, b: Point) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

export const onPath = (p: Point, gap = 0) => PATHS.some(({ points, width }) => points.slice(1).some((b, i) => distanceToLine(p, points[i], b) < width / 2 + gap));

const inLake = (p: Point, grow = 0) => ((p.x - LAKE.x) / (LAKE.rx + grow)) ** 2 + ((p.y - LAKE.y) / (LAKE.ry + grow)) ** 2 < 1;

/** The middle of a town nobody can build in */
const reserved = (p: Point, gap: number) =>
    onPath(p, gap) || inLake(p, 50 + gap) || near(p, PLAZA, PLAZA.r + gap)
    || near(p, FIRE, 175) || [HOME, ARCADE].some(h => Math.abs(p.x - h.x) < 150 && p.y > h.y - 190 && p.y < h.y + 70)
    || [MARKET, PETS, BOARD].some(h => Math.abs(p.x - h.x) < 120 && p.y > h.y - 140 && p.y < h.y + 70)
    || HOUSES.some(h => Math.abs(p.x - h.x) < 135 && p.y > h.y - 180 && p.y < h.y + 60)
    || p.x > 1340 && p.x < 1640 && p.y > 320 && p.y < 560
    || p.x > DOCK.x - 40 && p.x < DOCK.x + DOCK.w && Math.abs(p.y - DOCK.y - 20) < 70;

export const TREES: Tree[] = (() => {
    const trees: Tree[] = [];
    for (let i = 0; i < 900 && trees.length < 120; i++) {
        const forest = i % 2 === 0;
        const p = forest
            ? { x: FOREST.x + hash(`fx${i}`) * FOREST.w, y: FOREST.y + hash(`fy${i}`) * FOREST.h }
            : { x: 50 + hash(`tx${i}`) * (WIDTH - 100), y: 110 + hash(`ty${i}`) * (HEIGHT - 170) };
        if (reserved(p, 34) || trees.some(t => near(t, p, forest ? 82 : 120))) continue;
        if (!forest && trees.length > 95) continue;
        trees.push({ ...p, size: 0.85 + hash(`ts${i}`) * 0.4, kind: forest ? 0 : Math.floor(hash(`tk${i}`) * 2.4) });
    }
    return trees;
})();

export const LAMPS: Point[] = [
    { x: 1000, y: 780 }, { x: 1400, y: 780 }, { x: 1110, y: 1030 }, { x: 1290, y: 1030 }, { x: 1150, y: 620 }, { x: 700, y: 750 }, { x: 440, y: 620 }, { x: 440, y: 1010 },
    { x: 1250, y: 1260 }, { x: 1010, y: 1420 }, { x: 1540, y: 830 }, { x: 1760, y: 740 }, { x: 1590, y: 1220 }
];

export const BLOCKERS: Blocker[] = [
    { ...PLAZA, rx: 78, ry: 42, round: true },
    box(HOME, 200, 70), box(ARCADE, 220, 70), box(MARKET, 170, 46), box(PETS, 130, 56), box(BOARD, 84, 18),
    { ...FIRE, rx: 30, ry: 16, round: true },
    ...HOUSES.map(h => box(h, 170, 62)),
    ...TREES.map((t): Blocker => ({ x: t.x, y: t.y - 5, rx: 15 * t.size, ry: 9 * t.size, round: true })),
    ...LAMPS.map((l): Blocker => ({ x: l.x, y: l.y - 3, rx: 7, ry: 5, round: true }))
];

const onDock = (p: Point) => p.x > DOCK.x && p.x < DOCK.x + DOCK.w - 10 && p.y > DOCK.y + 4 && p.y < DOCK.y + DOCK.h - 2;

/** Feet are a bit wider than deep */
const FOOT_X = 13, FOOT_Y = 7;

export function isFree(p: Point) {
    if (!(p.x > 30 && p.x < WIDTH - 30 && p.y > 90 && p.y < HEIGHT - 24)) return false;
    if (inLake(p, 8) && !onDock(p)) return false;
    return !BLOCKERS.some(b => {
        const dx = Math.abs(p.x - b.x), dy = Math.abs(p.y - b.y);
        if (b.round) return (dx / (b.rx + FOOT_X)) ** 2 + (dy / (b.ry + FOOT_Y)) ** 2 < 1;
        return dx < b.rx + FOOT_X && dy < b.ry + FOOT_Y;
    });
}

/** Goes as far as possible, and slides along whatever is in the way */
export function move(from: Point, dx: number, dy: number): Point {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
    const p = { x: from.x, y: from.y };
    for (let i = 0; i < steps; i++) {
        if (isFree({ x: p.x + dx / steps, y: p.y + dy / steps })) {
            p.x += dx / steps;
            p.y += dy / steps;
        } else if (isFree({ x: p.x + dx / steps, y: p.y })) p.x += dx / steps;
        else if (isFree({ x: p.x, y: p.y + dy / steps })) p.y += dy / steps;
        else break;
    }
    return p;
}

/** The closest place to stand, for saves from before something was built there */
export function getFree(p: Point): Point {
    if (isFree(p)) return p;
    for (let r = 10; r < 400; r += 10) for (let a = 0; a < 16; a++) {
        const q = { x: p.x + Math.cos(a / 8 * Math.PI) * r, y: p.y + Math.sin(a / 8 * Math.PI) * r };
        if (isFree(q)) return q;
    }
    return { x: 1200, y: 560 };
}

export const canFish = (p: Point) => onDock(p) ? p.x > DOCK.x + 90 : inLake(p, 46);

/** Where the line goes */
export function getWater(p: Point): Point {
    const a = Math.atan2(LAKE.y - p.y, LAKE.x - p.x);
    return { x: p.x + Math.cos(a) * 105, y: p.y + Math.sin(a) * 75 };
}

/* People only walk along the paths, from one corner to the next */

export const NODES: Point[] = [];
export const LINKS: number[][] = [];
for (const { points } of PATHS) {
    let last = -1;
    for (const p of points) {
        let i = NODES.findIndex(n => near(n, p, 24));
        if (i < 0) {
            i = NODES.push(p) - 1;
            LINKS.push([]);
        }
        if (last >= 0 && last !== i) {
            LINKS[last].push(i);
            LINKS[i].push(last);
        }
        last = i;
    }
}

const FIND_TIME = 20 * 60_000;
const FIND_COUNT = 12;
const FIND_IDS = Object.keys(FINDS);

export interface Find extends Point {
    key: string;
    id: string;
}

/** New ones every twenty minutes. The same for everybody */
export function getFinds(now: number): Find[] {
    const round = Math.floor(now / FIND_TIME);
    const finds: Find[] = [];
    for (let i = 0, tries = 0; i < FIND_COUNT && tries < 200; tries++) {
        const at = `${round} ${tries}`;
        const p = { x: 80 + hash(`${at} x`) * (WIDTH - 160), y: 140 + hash(`${at} y`) * (HEIGHT - 220) };
        if (!isFree(p) || !isFree({ x: p.x, y: p.y + 24 }) || inLake(p, 20) || finds.some(f => near(f, p, 120))) continue;
        const inForest = p.x > FOREST.x && p.y < FOREST.y + FOREST.h;
        const roll = hash(`${at} id`);
        const id = roll > 0.95 ? "gem" : inForest ? roll > 0.4 ? "mushroom" : "acorn" : inLake(p, 160) ? "shell" : FIND_IDS[2 + Math.floor(roll * 3)];
        finds.push({ ...p, key: `${round}:${i}`, id });
        i++;
    }
    return finds;
}
