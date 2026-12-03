/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { drawAvatar, drawPet, heart, Pose } from "../lobby/avatar/drawAvatar";
import { Avatar, COLORS } from "../lobby/avatar/options";
import { getDaylight, mix } from "../lobby/draw";
import { hash } from "../lobby/hash";
import { shade } from "../lobby/room/drawRoom";
import { CROPS, getSeason, ITEMS, Season } from "./data";
import type { Actor, Game } from "./game";
import { ARCADE, BOARD, DOCK, FIRE, HEIGHT, HOME, HOUSES, LAKE, LAMPS, MARKET, PATHS, PETS, PLAZA, PLOT_SPOTS, Point, Tree, TREES, WIDTH } from "./map";
import { getGrowth, Plot } from "./save";

type Ctx = CanvasRenderingContext2D;

export interface Scene {
    time: number;
    date: Date;
    calm: boolean;
    getAvatar(id: string): Avatar;
    getPicture(id: string): { image: CanvasImageSource | null; letter: string; } | undefined;
}

const FONT = '"Segoe UI Variable", "Segoe UI", sans-serif';

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[], color: string | CanvasGradient) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

function line(ctx: Ctx, color: string, width: number, path: () => void) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    path();
    ctx.stroke();
}

function shape(ctx: Ctx, color: string, path: () => void) {
    ctx.fillStyle = color;
    ctx.beginPath();
    path();
    ctx.closePath();
    ctx.fill();
}

function pill(ctx: Ctx, x: number, y: number, text: string, dark = true, size = 14) {
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(text).width + size * 1.3, h = size * 1.65;
    box(ctx, x - w / 2, y - h / 2, w, h, h / 2, dark ? "rgb(14 12 20 / 0.74)" : "rgb(255 255 255 / 0.95)");
    ctx.fillStyle = dark ? "#ffffff" : "#1c1a24";
    ctx.fillText(text, x, y + 0.5);
}

/** Long words of other people shouldn't cover the whole town */
export function wrap(text: string, length = 26, rows = 3) {
    const lines = [""];
    for (let word of text.replace(/\s+/g, " ").trim().split(" ")) {
        if (word.length > length) word = word.slice(0, length - 1) + "…";
        const last = lines[lines.length - 1];
        if (last && (last + " " + word).length > length) {
            if (lines.length === rows) {
                lines[rows - 1] = last + " …";
                break;
            }
            lines.push(word);
        } else lines[lines.length - 1] = last ? `${last} ${word}` : word;
    }
    return lines;
}

function bubble(ctx: Ctx, x: number, y: number, text: string) {
    const lines = wrap(text);
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = Math.max(34, ...lines.map(l => ctx.measureText(l).width)) + 24, h = lines.length * 19 + 14;
    shape(ctx, "rgb(255 255 255 / 0.96)", () => {
        ctx.moveTo(x - 7, y - 10);
        ctx.lineTo(x + 7, y - 10);
        ctx.lineTo(x, y);
    });
    box(ctx, x - w / 2, y - h - 8, w, h, 15, "rgb(255 255 255 / 0.96)");
    ctx.fillStyle = "#1c1a24";
    lines.forEach((l, i) => ctx.fillText(l, x, y - h - 8 + 17 + i * 19));
}

interface Palette {
    grass: string;
    tuft: string;
    path: string;
    edge: string;
    leaves: string[];
    water: string;
    deep: string;
}

const PALETTES: Record<Season, Palette> = {
    winter: { grass: "#dfe9f2", tuft: "#c6d6e6", path: "#d9c8b4", edge: "#c3b29e", leaves: ["#cfe0ea", "#b9d2de", "#a7c6ba"], water: "#a5d3ec", deep: "#86bfe0" },
    spring: { grass: "#a9dd8f", tuft: "#8fcb78", path: "#ecd4a8", edge: "#d9bd8c", leaves: ["#ffb7d2", "#8fd07c", "#ffd0e0"], water: "#7fcdf0", deep: "#5db8e6" },
    summer: { grass: "#93d47c", tuft: "#7ac266", path: "#efd39c", edge: "#dabb80", leaves: ["#57b866", "#6cc56f", "#48a65c"], water: "#68c6f2", deep: "#43b0e8" },
    autumn: { grass: "#c3cf7e", tuft: "#aebb68", path: "#e6c795", edge: "#cfae7b", leaves: ["#f0913f", "#e9b23f", "#d9663c"], water: "#7dbfdd", deep: "#5ea9cf" }
};

function ground(ctx: Ctx, p: Palette, s: Scene, see: (x: number, y: number, r: number) => boolean) {
    ctx.fillStyle = p.grass;
    ctx.fillRect(-400, -400, WIDTH + 800, HEIGHT + 800);
    // Darker all around, so the end of the town is easy to see
    box(ctx, -400, -400, WIDTH + 800, 490, 0, shade(p.grass, -0.12));
    for (const { points, width } of PATHS) for (const [w, color] of [[width + 10, p.edge], [width, p.path]] as const) line(ctx, color, w, () => points.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    // Again without the edge, so crossings have none
    for (const { points, width } of PATHS) line(ctx, p.path, width, () => points.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));

    for (const { x, y, i } of TUFTS) {
        if (!see(x, y, 20)) continue;
        if (i % 7 === 0 && p !== PALETTES.winter) {
            oval(ctx, x, y, 3.4, 3.4, COLORS[8 + i % 10]);
            oval(ctx, x, y, 1.5, 1.5, "#fff6d0");
        } else line(ctx, p.tuft, 3, () => {
            ctx.moveTo(x - 5, y - 6);
            ctx.lineTo(x, y);
            ctx.lineTo(x + 5, y - 7);
        });
    }

    oval(ctx, PLAZA.x, PLAZA.y, PLAZA.r + 8, (PLAZA.r + 8) * 0.64, p.edge);
    oval(ctx, PLAZA.x, PLAZA.y, PLAZA.r, PLAZA.r * 0.64, shade(p.path, 0.16));
    for (const r of [0.82, 0.6]) line(ctx, p.edge, 2.5, () => ctx.ellipse(PLAZA.x, PLAZA.y, PLAZA.r * r, PLAZA.r * r * 0.64, 0, 0, 7));

    oval(ctx, LAKE.x, LAKE.y, LAKE.rx + 26, LAKE.ry + 22, p.path);
    oval(ctx, LAKE.x, LAKE.y, LAKE.rx + 4, LAKE.ry + 4, shade(p.water, 0.4));
    oval(ctx, LAKE.x, LAKE.y, LAKE.rx - 4, LAKE.ry - 4, p.water);
    oval(ctx, LAKE.x + 14, LAKE.y + 14, LAKE.rx - 70, LAKE.ry - 60, p.deep);
    const t = s.calm ? 0 : s.time;
    for (let i = 0; i < 16; i++) {
        const a = hash(`w${i}`) * 6.28, r = Math.sqrt(hash(`v${i}`)) * 0.82;
        const x = LAKE.x + Math.cos(a) * r * LAKE.rx + Math.sin(t * 0.5 + i) * 8, y = LAKE.y + Math.sin(a) * r * LAKE.ry;
        line(ctx, `rgb(255 255 255 / ${0.25 + 0.2 * Math.sin(t + i * 2)})`, 3, () => {
            ctx.moveTo(x - 15, y);
            ctx.quadraticCurveTo(x - 7, y - 5, x, y);
            ctx.quadraticCurveTo(x + 7, y + 5, x + 15, y);
        });
    }
    for (let i = 0; i < 5; i++) {
        const a = 1.1 + i * 0.5, x = LAKE.x + Math.cos(a) * (LAKE.rx - 60), y = LAKE.y + Math.sin(a) * (LAKE.ry - 44);
        shape(ctx, "#4fae67", () => {
            ctx.ellipse(x, y, 20, 12, 0, 0.5, 5.9);
            ctx.lineTo(x, y);
        });
        if (i % 2) oval(ctx, x - 3, y - 4, 6, 5, "#ff9ec2");
    }
    // Dock
    for (const x of [DOCK.x + 70, DOCK.x + DOCK.w - 12]) for (const y of [DOCK.y + 2, DOCK.y + DOCK.h + 8]) box(ctx, x - 4, y - 6, 8, 20, 3, "#7a5638");
    box(ctx, DOCK.x, DOCK.y + 5, DOCK.w, DOCK.h, 5, "#8a6240");
    box(ctx, DOCK.x, DOCK.y, DOCK.w, DOCK.h, 5, "#c0905f");
    for (let x = DOCK.x + 16; x < DOCK.x + DOCK.w - 4; x += 16) line(ctx, "rgb(90 58 30 / 0.4)", 2, () => {
        ctx.moveTo(x, DOCK.y + 3);
        ctx.lineTo(x, DOCK.y + DOCK.h - 3);
    });
}

const TUFT_HIDDEN: boolean[] = Array.from({ length: 420 }, (_, i) => {
    const p = { x: hash(`g${i}`) * WIDTH, y: 110 + hash(`h${i}`) * (HEIGHT - 130) };
    const lake = ((p.x - LAKE.x) / (LAKE.rx + 34)) ** 2 + ((p.y - LAKE.y) / (LAKE.ry + 30)) ** 2 < 1;
    const plaza = ((p.x - PLAZA.x) / (PLAZA.r + 16)) ** 2 + ((p.y - PLAZA.y) / (PLAZA.r * 0.64 + 16)) ** 2 < 1;
    return lake || plaza || p.x > DOCK.x - 20 && p.x < DOCK.x + DOCK.w && Math.abs(p.y - DOCK.y - 20) < 40
        || PATHS.some(({ points, width }) => points.slice(1).some((b, k) => {
            const a = points[k], dx = b.x - a.x, dy = b.y - a.y, at = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
            return Math.hypot(p.x - a.x - dx * at, p.y - a.y - dy * at) < width / 2 + 14;
        }))
        || p.x > 1350 && p.x < 1630 && p.y > 335 && p.y < 520;
});
/** Where grass grows, worked out once instead of every frame */
const TUFTS = TUFT_HIDDEN.flatMap((hidden, i) => hidden ? [] : [{ x: hash(`g${i}`) * WIDTH, y: 110 + hash(`h${i}`) * (HEIGHT - 130), i }]);
/** Where each snowflake or leaf starts */
const FLAKES = Array.from({ length: 90 }, (_, i) => ({ x: hash(`s${i}`), y: hash(`r${i}`), speed: 0.6 + hash(`q${i}`) * 0.7 }));

function tree(ctx: Ctx, t: Tree, p: Palette, s: Scene, season: Season) {
    const { x, y, size } = t, sway = s.calm ? 0 : Math.sin(s.time * 0.9 + x) * 2;
    oval(ctx, x + 4, y + 2, 34 * size, 12 * size, "rgb(20 40 30 / 0.18)");
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    if (t.kind === 0 && x > 1700) {
        box(ctx, -6, -26, 12, 28, 3, "#7d5a42");
        const leaf = season === "winter" ? "#7fa894" : "#3f9464";
        for (let i = 0; i < 3; i++) {
            const w = 42 - i * 9, b = -18 - i * 28;
            shape(ctx, shade(leaf, i * 0.08), () => {
                ctx.moveTo(-w + sway * i * 0.4, b);
                ctx.quadraticCurveTo(0, b + 9, w + sway * i * 0.4, b);
                ctx.lineTo(sway * (i + 1) * 0.5, b - 48);
            });
            if (season === "winter") shape(ctx, "#f4f9ff", () => {
                ctx.moveTo(-w * 0.4 + sway * i * 0.5, b - 28);
                ctx.quadraticCurveTo(0, b - 20, w * 0.4 + sway * i * 0.5, b - 28);
                ctx.lineTo(sway * (i + 1) * 0.5, b - 48);
            });
        }
    } else {
        const leaf = p.leaves[(t.kind + Math.floor(x)) % p.leaves.length];
        box(ctx, -7, -44, 14, 46, 4, "#8a6448");
        oval(ctx, sway * 0.5, -72, 44, 42, shade(leaf, -0.14));
        oval(ctx, sway - 14, -80, 27, 26, leaf);
        oval(ctx, sway + 15, -86, 25, 24, leaf);
        oval(ctx, sway - 2, -98, 25, 22, shade(leaf, 0.12));
        if (t.kind === 2 && season !== "winter") for (const [ax, ay] of [[-20, -70], [14, -66], [2, -92], [26, -84]]) oval(ctx, sway + ax, ay, 5.4, 5.4, "#ff4d5e");
    }
    ctx.restore();
}

function windowPane(ctx: Ctx, x: number, y: number, w: number, h: number, lit: number, wall: string) {
    box(ctx, x - 4, y - 4, w + 8, h + 8, 6, "#ffffff");
    box(ctx, x, y, w, h, 3, mix("#a9d8f2", "#ffd98a", lit));
    box(ctx, x + w / 2 - 1.5, y, 3, h, 0, "#ffffff");
    box(ctx, x - 7, y + h + 4, w + 14, 6, 3, shade(wall, -0.18));
}

function house(ctx: Ctx, { x, y }: Point, roof: string, wall: string, lit: number, w = 170, snow = false) {
    const h = 88, l = x - w / 2;
    oval(ctx, x, y + 2, w * 0.6, 16, "rgb(20 40 30 / 0.18)");
    box(ctx, l, y - h, w, h, [6, 6, 4, 4], wall);
    box(ctx, l, y - 14, w, 14, [0, 0, 4, 4], shade(wall, -0.14));
    windowPane(ctx, l + 20, y - 66, 34, 32, lit, wall);
    windowPane(ctx, l + w - 54, y - 66, 34, 32, lit, wall);
    box(ctx, x - 21, y - 58, 42, 58, [20, 20, 2, 2], shade(roof, -0.25));
    box(ctx, x - 17, y - 54, 34, 54, [17, 17, 0, 0], shade(roof, 0.06));
    oval(ctx, x + 10, y - 26, 3, 3, "#ffe08a");
    box(ctx, l + w - 48, y - h - 74, 22, 44, 3, shade(wall, -0.25));
    shape(ctx, shade(roof, -0.08), () => {
        ctx.moveTo(l - 16, y - h + 10);
        ctx.lineTo(l + 26, y - h - 62);
        ctx.quadraticCurveTo(x, y - h - 68, l + w - 26, y - h - 62);
        ctx.lineTo(l + w + 16, y - h + 10);
        ctx.quadraticCurveTo(x, y - h + 18, l - 16, y - h + 10);
    });
    for (let i = 1; i < 4; i++) line(ctx, "rgb(255 255 255 / 0.16)", 4, () => {
        ctx.moveTo(l - 14 + i * 10, y - h + 8 - i * 17);
        ctx.quadraticCurveTo(x, y - h + 15 - i * 18, l + w + 14 - i * 10, y - h + 8 - i * 17);
    });
    if (snow) shape(ctx, "#f6faff", () => {
        ctx.moveTo(l + 8, y - h - 32);
        ctx.lineTo(l + 26, y - h - 63);
        ctx.quadraticCurveTo(x, y - h - 69, l + w - 26, y - h - 63);
        ctx.lineTo(l + w - 8, y - h - 32);
        for (let i = 0; i < 5; i++) ctx.quadraticCurveTo(l + w - 8 - (i + 0.5) * (w - 16) / 5, y - h - 18, l + w - 8 - (i + 1) * (w - 16) / 5, y - h - 34);
    });
}

function stall(ctx: Ctx, { x, y }: Point) {
    oval(ctx, x, y + 2, 98, 15, "rgb(20 40 30 / 0.18)");
    for (const s of [-1, 1]) box(ctx, x + s * 78 - 4, y - 106, 8, 106, 3, "#8a6240");
}

/** In front of whoever stands behind it */
function awning(ctx: Ctx, { x, y }: Point, color: string) {
    for (let i = 0; i < 8; i++) box(ctx, x - 96 + i * 24, y - 132, 24, 42, [0, 0, 12, 12], i % 2 ? "#ffffff" : color);
    box(ctx, x - 98, y - 138, 196, 12, 6, shade(color, -0.12));
}

function fountain(ctx: Ctx, s: Scene, frozen: boolean) {
    const { x, y } = PLAZA, t = s.calm ? 1 : s.time;
    oval(ctx, x, y + 8, 90, 48, "rgb(30 30 50 / 0.16)");
    oval(ctx, x, y, 84, 46, "#b9bfcd");
    oval(ctx, x, y - 8, 84, 46, "#d9deea");
    oval(ctx, x, y - 8, 70, 36, frozen ? "#cfe8f7" : "#69c3ee");
    for (let i = 0; i < 3; i++) {
        const r = (t * 0.5 + i / 3) % 1;
        line(ctx, `rgb(255 255 255 / ${0.5 * (1 - r)})`, 2, () => ctx.ellipse(x, y - 8, 14 + r * 52, 8 + r * 26, 0, 0, 7));
    }
    box(ctx, x - 10, y - 62, 20, 56, 5, "#c3c9d6");
    oval(ctx, x, y - 62, 32, 14, "#d9deea");
    oval(ctx, x, y - 64, 26, 10, frozen ? "#cfe8f7" : "#7fd0f5");
    box(ctx, x - 5, y - 88, 10, 26, 4, "#c3c9d6");
    if (!frozen) for (const d of [-1, 1]) for (let i = 0; i < 2; i++) line(ctx, "rgb(220 244 255 / 0.85)", 3, () => {
        ctx.moveTo(x, y - 90);
        ctx.quadraticCurveTo(x + d * (14 + i * 14), y - 100 - i * 4 + Math.sin(t * 5 + i) * 2, x + d * (26 + i * 26), y - 60 + i * 44);
    });
    heart(ctx, x, y - 96 + Math.sin(t * 2) * 2, 9, "#f0447c");
}

function plot(ctx: Ctx, at: Point, p: Plot | null, now: number, s: Scene) {
    box(ctx, at.x - 36, at.y - 24, 72, 50, 12, "#7a5338");
    box(ctx, at.x - 33, at.y - 22, 66, 44, 10, p?.watered ? "#5f3f2a" : "#946846");
    for (let i = 0; i < 3; i++) line(ctx, "rgb(40 22 10 / 0.22)", 3, () => {
        ctx.moveTo(at.x - 25, at.y - 11 + i * 13);
        ctx.lineTo(at.x + 25, at.y - 11 + i * 13);
    });
    if (!p) return;
    const g = getGrowth(p, now), { color, icon } = CROPS[p.crop];
    const sway = s.calm ? 0 : Math.sin(s.time * 2 + at.x) * 1.4;
    if (g >= 1) {
        ctx.font = '25px "Segoe UI Emoji"';
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#000";
        const hop = s.calm ? 0 : Math.abs(Math.sin(s.time * 3)) * 3;
        for (const [dx, dy] of [[-16, 2], [16, 2], [0, 14]]) ctx.fillText(icon, at.x + dx, at.y + dy - hop);
        return;
    }
    for (const [dx, dy] of [[-18, -6], [0, 6], [18, -6], [-12, 16], [13, 16]]) {
        const x = at.x + dx, y = at.y + dy, h = 4 + g * 18;
        line(ctx, "#4c9a4f", 3, () => {
            ctx.moveTo(x, y);
            ctx.lineTo(x + sway, y - h);
        });
        for (const d of [-1, 1]) oval(ctx, x + sway * 0.6 + d * (2 + g * 4), y - h * 0.7, 2 + g * 4, 1.5 + g * 2, "#62b862");
        if (g > 0.6) oval(ctx, x + sway, y - h, 2 + g * 3, 2 + g * 3, color);
    }
}

function drawBoard(ctx: Ctx, { x, y }: Point) {
    oval(ctx, x, y + 1, 50, 9, "rgb(20 40 30 / 0.18)");
    for (const s of [-1, 1]) box(ctx, x + s * 34 - 4, y - 74, 8, 74, 3, "#7a5638");
    box(ctx, x - 48, y - 86, 96, 56, 7, "#8a6240");
    box(ctx, x - 42, y - 80, 84, 44, 4, "#c99a66");
    for (const [dx, dy, r] of [[-28, -70, -0.06], [0, -72, 0.04], [27, -69, -0.03]]) {
        ctx.save();
        ctx.translate(x + dx, y + dy);
        ctx.rotate(r);
        box(ctx, -11, -4, 22, 27, 2, "#fffdf2");
        for (let i = 0; i < 3; i++) box(ctx, -7, 2 + i * 6, 14 - i * 3, 2, 1, "#b5ad9b");
        oval(ctx, 0, -3, 2.6, 2.6, "#e5383b");
        ctx.restore();
    }
}

function arcade(ctx: Ctx, { x, y }: Point, s: Scene, lit: number) {
    oval(ctx, x, y + 2, 130, 17, "rgb(20 40 30 / 0.18)");
    box(ctx, x - 110, y - 126, 220, 126, [14, 14, 4, 4], "#4b3f8f");
    box(ctx, x - 110, y - 16, 220, 16, [0, 0, 4, 4], "#382f70");
    box(ctx, x - 90, y - 74, 52, 48, 8, mix("#7ad7ff", "#ffe08a", lit));
    box(ctx, x + 38, y - 74, 52, 48, 8, mix("#ff9ad5", "#ffe08a", lit));
    box(ctx, x - 24, y - 70, 48, 70, [12, 12, 0, 0], "#241d4d");
    box(ctx, x - 20, y - 66, 40, 66, [10, 10, 0, 0], "#6fe0d2");
    box(ctx, x - 1.5, y - 66, 3, 66, 0, "#241d4d");
    box(ctx, x - 120, y - 168, 240, 52, 16, "#2c245f");
    const t = s.calm ? 0 : s.time;
    for (let i = 0; i < 14; i++) oval(ctx, x - 108 + i * 16.6, y - 162, 3.4, 3.4, (Math.floor(t * 3) + i) % 2 ? "#ffd23d" : "#ff6fb0");
    for (let i = 0; i < 14; i++) oval(ctx, x - 108 + i * 16.6, y - 122, 3.4, 3.4, (Math.floor(t * 3) + i) % 2 ? "#ff6fb0" : "#ffd23d");
    ctx.font = `800 25px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff4c9";
    ctx.fillText("STAR CATCH", x, y - 141);
}

function petHut(ctx: Ctx, { x, y }: Point, snow: boolean) {
    oval(ctx, x, y + 2, 74, 14, "rgb(20 40 30 / 0.18)");
    box(ctx, x - 58, y - 62, 116, 62, [8, 8, 4, 4], "#f6dcb0");
    box(ctx, x - 22, y - 46, 44, 46, [22, 22, 0, 0], "#6b4a35");
    shape(ctx, "#e0693f", () => {
        ctx.moveTo(x - 74, y - 54);
        ctx.lineTo(x, y - 112);
        ctx.lineTo(x + 74, y - 54);
        ctx.quadraticCurveTo(x, y - 66, x - 74, y - 54);
    });
    if (snow) shape(ctx, "#f6faff", () => {
        ctx.moveTo(x - 38, y - 83);
        ctx.lineTo(x, y - 113);
        ctx.lineTo(x + 38, y - 83);
        ctx.quadraticCurveTo(x, y - 90, x - 38, y - 83);
    });
    oval(ctx, x, y - 74, 7, 5.5, "#fff3dc");
    for (const [dx, dy] of [[-9, -81], [-3, -86], [4, -86], [10, -81]]) oval(ctx, x + dx, y + dy, 2.7, 3.2, "#fff3dc");
    oval(ctx, x + 52, y - 2, 16, 6, "#4aa3df");
    oval(ctx, x + 52, y - 5, 12, 4, "#8a5a38");
}

function campfire(ctx: Ctx, s: Scene) {
    const { x, y } = FIRE, t = s.calm ? 1 : s.time;
    for (let i = 0; i < 9; i++) {
        const a = i / 9 * 6.28;
        oval(ctx, x + Math.cos(a) * 30, y + Math.sin(a) * 15, 8, 6, i % 2 ? "#9aa0ad" : "#858b99");
    }
    for (const r of [-0.5, 0.5]) {
        ctx.save();
        ctx.translate(x, y - 3);
        ctx.rotate(r);
        box(ctx, -20, -4, 40, 8, 4, "#6b4a35");
        ctx.restore();
    }
    ([["#ff6a2b", 17, 46], ["#ffa52e", 12, 33], ["#ffe08a", 7, 19]] as const).forEach(([c, w, h], i) => {
        const tall = h + Math.sin(t * 8 + i) * 5;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(x - w, y - 5);
        ctx.quadraticCurveTo(x - w, y - tall * 0.6, x + Math.sin(t * 5 + i) * 4, y - tall);
        ctx.quadraticCurveTo(x + w, y - tall * 0.6, x + w, y - 5);
        ctx.fill();
    });
}

function lamp(ctx: Ctx, { x, y }: Point, lit: number) {
    oval(ctx, x, y, 12, 4, "rgb(20 40 30 / 0.2)");
    box(ctx, x - 3, y - 76, 6, 76, 3, "#3d3a4c");
    box(ctx, x - 12, y - 100, 24, 26, 8, "#3d3a4c");
    box(ctx, x - 8, y - 96, 16, 18, 5, mix("#cfd8e4", "#ffe29a", lit));
}

function actor(ctx: Ctx, a: Actor, s: Scene) {
    const pose: Pose = {
        time: s.time + hash(a.id) * 10, walking: a.walking, facing: a.facing, talking: a.talking || !!a.say && !a.asleep, sleeping: a.asleep,
        sitting: a.emote === "sit", dancing: a.emote === "dance", waving: a.emote === "wave", mood: a.emote === "heart" ? "love" : a.emote === "dance" ? "party" : "normal"
    };
    ctx.save();
    ctx.translate(a.x, a.y);
    oval(ctx, 0, 1, 19, 6, "rgb(20 30 40 / 0.22)");
    drawAvatar(ctx, s.getAvatar(a.id), pose, s.getPicture(a.id));
    ctx.restore();
}

const petPath: Point[] = [];

/** Follows a few steps behind */
function pet(me: Actor): Point & { facing: number; } {
    const last = petPath[petPath.length - 1];
    if (!last || Math.hypot(last.x - me.x, last.y - me.y) > 300) petPath.length = 0;
    if (!last || petPath.length === 0 || Math.hypot(last.x - me.x, last.y - me.y) > 3) petPath.push({ x: me.x, y: me.y });
    if (petPath.length > 15) petPath.shift();
    const at = petPath.length > 14 ? petPath[0] : { x: me.x - 40 * me.facing, y: me.y + 3 };
    return { ...at, facing: me.x < at.x ? -1 : 1 };
}

/** The town, from where you are. Returns the camera, to find out what was clicked */
export function getCamera(width: number, height: number, at: Point) {
    const scale = Math.max(0.62, Math.min(1.7, Math.max(height / 740, width / 1650)));
    const limit = (p: number, size: number, full: number) => full <= size ? full / 2 : Math.max(size / 2, Math.min(full - size / 2, p));
    return { scale, x: limit(at.x, width / scale, WIDTH), y: limit(at.y - 30, height / scale, HEIGHT) };
}

export const toWorld = (camera: ReturnType<typeof getCamera>, width: number, height: number, x: number, y: number): Point => ({ x: (x - width / 2) / camera.scale + camera.x, y: (y - height / 2) / camera.scale + camera.y });

export function drawTown(ctx: Ctx, game: Game, s: Scene, width: number, height: number, camera = getCamera(width, height, game.me)) {
    const now = s.date.getTime(), season = getSeason(s.date), p = PALETTES[season], snow = season === "winter";
    const day = getDaylight(s.date), night = 1 - day, lit = Math.min(1, night * 1.4);
    const view = { l: camera.x - width / camera.scale / 2, t: camera.y - height / camera.scale / 2, r: camera.x + width / camera.scale / 2, b: camera.y + height / camera.scale / 2 };
    const see = (x: number, y: number, r: number) => x + r > view.l && x - r < view.r && y + r > view.t && y - r * 1.4 < view.b;

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-camera.x, -camera.y);
    ground(ctx, p, s, see);
    PLOT_SPOTS.forEach((at, i) => plot(ctx, at, game.save.plots[i], now, s));

    if (game.target) {
        const r = 12 + Math.sin(s.time * 6) * 2;
        line(ctx, "rgb(255 255 255 / 0.8)", 3, () => ctx.ellipse(game.target!.x, game.target!.y, r, r * 0.5, 0, 0, 7));
    }

    const things: [number, () => void][] = [];
    const add = (x: number, y: number, r: number, paint: () => void) => {
        if (see(x, y, r)) things.push([y, paint]);
    };
    for (const t of TREES) add(t.x, t.y, 130, () => {
        // Whoever stands behind it should still be seen
        const hides = [game.me, ...game.folk].some(a => a.y < t.y && a.y > t.y - 150 * t.size && Math.abs(a.x - t.x) < 56 * t.size);
        if (hides) ctx.globalAlpha = 0.45;
        tree(ctx, t, p, s, season);
        ctx.globalAlpha = 1;
    });
    for (const l of LAMPS) add(l.x, l.y, 100, () => lamp(ctx, l, lit));
    add(HOME.x, HOME.y, 190, () => {
        house(ctx, HOME, COLORS[game.save.roof], "#fff1dc", lit, 200, snow);
        pill(ctx, HOME.x, HOME.y - 104, "Home", false, 13);
    });
    HOUSES.forEach((h, i) => add(h.x, h.y, 180, () => {
        const owner = game.houses.find(x => x.slot === i);
        const own = owner && s.getAvatar(owner.id);
        house(ctx, h, own ? COLORS[own.outfitColor > 5 ? own.outfitColor : own.hairColor > 5 ? own.hairColor : 8 + i] : "#a7a2b3", owner ? ["#fff1dc", "#e8f0ff", "#ffe6ea", "#eaf7e4"][i % 4] : "#dcd8e2", owner ? lit : 0, 170, snow);
        if (owner) pill(ctx, h.x, h.y - 104, owner.name.length > 18 ? owner.name.slice(0, 17) + "…" : owner.name, false, 13);
    }));
    add(MARKET.x, MARKET.y - 34, 160, () => stall(ctx, MARKET));
    add(MARKET.x, MARKET.y, 160, () => {
        // The counter hides the keeper's legs
        box(ctx, MARKET.x - 84, MARKET.y - 42, 168, 42, 6, "#b98352");
        box(ctx, MARKET.x - 90, MARKET.y - 50, 180, 14, 6, "#d6a673");
        ctx.font = '22px "Segoe UI Emoji"';
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#000";
        ["🥕", "🍓", "🐟", "🌷", "🍄"].forEach((icon, i) => ctx.fillText(icon, MARKET.x - 62 + i * 31, MARKET.y - 47));
        awning(ctx, MARKET, "#f0447c");
    });
    add(BOARD.x, BOARD.y, 110, () => drawBoard(ctx, BOARD));
    add(ARCADE.x, ARCADE.y, 200, () => arcade(ctx, ARCADE, s, lit));
    add(PETS.x, PETS.y, 130, () => petHut(ctx, PETS, snow));
    add(PLAZA.x, PLAZA.y + 30, 130, () => fountain(ctx, s, snow));
    add(FIRE.x, FIRE.y, 90, () => campfire(ctx, s));
    for (const f of game.finds) if (!game.save.found.includes(f.key)) add(f.x, f.y, 40, () => {
        const hop = s.calm ? 0 : Math.abs(Math.sin(s.time * 2 + f.x)) * 4;
        oval(ctx, f.x, f.y + 2, 11, 4, "rgb(20 40 30 / 0.2)");
        ctx.font = '23px "Segoe UI Emoji"';
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#000";
        ctx.fillText(ITEMS[f.id].icon, f.x, f.y - hop);
        const tw = (s.time * 0.8 + hash(f.key)) % 1;
        oval(ctx, f.x + 11, f.y - 20 - hop, 2.6 * (1 - tw), 2.6 * (1 - tw), "#ffffff");
    });
    for (const f of game.folk) add(f.x, f.y, 130, () => actor(ctx, f, s));
    const mine = s.getAvatar("me");
    if (mine.pet) {
        const at = pet(game.me);
        add(at.x, at.y, 60, () => {
            ctx.save();
            ctx.translate(at.x, at.y);
            ctx.scale(at.facing, 1);
            oval(ctx, 0, 1, 12, 4, "rgb(20 30 40 / 0.2)");
            drawPet(ctx, mine.pet, s.time * (game.me.walking ? 2.4 : 1));
            ctx.restore();
        });
    }
    things.push([game.me.y, () => {
        actor(ctx, game.me, s);
        const f = game.fishing;
        if (!f) return;
        const hx = game.me.x + game.me.facing * 34, hy = game.me.y - 62;
        line(ctx, "#8a5a38", 4, () => {
            ctx.moveTo(game.me.x + game.me.facing * 16, game.me.y - 24);
            ctx.lineTo(hx, hy);
        });
        const bob = f.phase === "bite" ? 7 + Math.sin(s.time * 30) * 3 : Math.sin(s.time * 3) * 2;
        line(ctx, "rgb(255 255 255 / 0.8)", 1.4, () => {
            ctx.moveTo(hx, hy);
            ctx.quadraticCurveTo((hx + f.at.x) / 2, Math.max(hy, f.at.y) + 4, f.at.x, f.at.y + bob);
        });
        line(ctx, "rgb(255 255 255 / 0.6)", 2, () => ctx.ellipse(f.at.x, f.at.y + 5, 10 + Math.sin(s.time * 4) * 2, 4, 0, 0, 7));
        oval(ctx, f.at.x, f.at.y + bob, 6, 6, "#ffffff");
        shape(ctx, "#ff375f", () => ctx.arc(f.at.x, f.at.y + bob, 6, Math.PI, 0));
    }]);
    for (const [, paint] of things.sort((a, b) => a[0] - b[0])) paint();

    // Weather, in the world so that it doesn't follow the camera
    if (!s.calm && season !== "summer") {
        // Snow is one shape, filled once
        if (season === "winter") ctx.beginPath();
        FLAKES.forEach((f, i) => {
            const speed = season === "winter" ? 60 : 34, w = view.r - view.l, h = view.b - view.t;
            const x = view.l + (f.x * w + Math.sin(s.time * 0.7 + i) * 30 + s.time * 14 + 1e5 - view.l % w) % w;
            const y = view.t + (f.y * h + s.time * speed * f.speed + 1e5 - view.t % h) % h;
            if (season === "winter") {
                const size = 2.4 + i % 3;
                ctx.moveTo(x + size, y);
                ctx.ellipse(x, y, size, size, 0, 0, 7);
            } else if (i % 3 === 0) {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(s.time * 1.5 + i);
                oval(ctx, 0, 0, 6, 3, p.leaves[i % p.leaves.length]);
                ctx.restore();
            }
        });
        if (season === "winter") {
            ctx.fillStyle = "rgb(255 255 255 / 0.85)";
            ctx.fill();
        }
    }

    if (night > 0.02) {
        // Bright things get darker than dark ones, so snow doesn't glow
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = mix("#ffffff", snow ? "#5359a0" : "#5d60a8", night);
        ctx.fillRect(view.l - 5, view.t - 5, view.r - view.l + 10, view.b - view.t + 10);
        ctx.globalCompositeOperation = "lighter";
        const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
            if (!see(x, y, r)) return;
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, color + Math.round(alpha * lit * 255).toString(16).padStart(2, "0"));
            g.addColorStop(1, color + "00");
            ctx.fillStyle = g;
            ctx.fillRect(x - r, y - r, r * 2, r * 2);
        };
        for (const l of LAMPS) glow(l.x, l.y - 84, 120, "#ffb85c", 0.4);
        for (const h of [HOME, ...game.houses.map(x => HOUSES[x.slot])]) for (const d of [-48, 48]) glow(h.x + d, h.y - 48, 62, "#ffb85c", 0.34);
        glow(FIRE.x, FIRE.y - 14, 190, "#ff8030", 0.5);
        glow(ARCADE.x, ARCADE.y - 100, 190, "#9a50ff", 0.4);
        glow(MARKET.x, MARKET.y - 60, 120, "#ffcf7a", 0.35);
        // Nothing glows in the winter, so there's nothing to draw
        if (!s.calm && season !== "winter") for (let i = 0; i < 24; i++) {
            const x = hash(`l${i}`) * WIDTH + Math.sin(s.time * 0.6 + i) * 40, y = 300 + hash(`m${i}`) * (HEIGHT - 400) + Math.cos(s.time * 0.5 + i * 2) * 24;
            glow(x, y, 16, season === "summer" || season === "spring" ? "#d8ff7a" : "#ffffff", 0.5 + 0.4 * Math.sin(s.time * 2 + i));
        }
        ctx.globalCompositeOperation = "source-over";
    }

    // Words go on top of everything
    for (const f of game.folk) if (see(f.x, f.y, 100)) pill(ctx, f.x, f.y + 16, f.name.length > 18 ? f.name.slice(0, 17) + "…" : f.name, true, 13);
    for (const f of game.folk) if (f.say && see(f.x, f.y, 180)) bubble(ctx, f.x, f.y - (f.asleep ? 44 : 104), f.say);
    if (game.fishing?.phase === "bite") {
        ctx.font = `900 46px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.lineWidth = 8;
        ctx.strokeStyle = "#ffffff";
        ctx.strokeText("!", game.me.x, game.me.y - 118);
        ctx.fillStyle = "#ff375f";
        ctx.fillText("!", game.me.x, game.me.y - 118);
    } else if (game.fishing?.phase === "show") {
        ctx.font = '44px "Segoe UI Emoji"';
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#000";
        ctx.fillText(game.fishing.icon, game.me.x, game.me.y - 142);
        pill(ctx, game.me.x, game.me.y - 122, game.fishing.text, false, 15);
    }
    for (const f of game.floats) {
        const at = (now - f.at) / 1600;
        if (at < 0 || at > 1) continue;
        ctx.globalAlpha = 1 - at ** 2;
        ctx.font = `800 19px ${FONT}`;
        ctx.textAlign = "center";
        ctx.lineWidth = 5;
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgb(20 16 30 / 0.75)";
        ctx.strokeText(f.text, f.x, f.y - at * 46);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(f.text, f.x, f.y - at * 46);
        ctx.globalAlpha = 1;
    }
    ctx.restore();
    return camera;
}

/** The whole town at once */
export function drawMap(canvas: HTMLCanvasElement, game: Game) {
    const ctx = canvas.getContext("2d")!, k = canvas.width / WIDTH;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const p = PALETTES[getSeason(new Date())];
    ctx.fillStyle = p.grass;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (const { points, width } of PATHS) line(ctx, p.path, width + 14, () => points.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    oval(ctx, PLAZA.x, PLAZA.y, PLAZA.r, PLAZA.r * 0.64, p.path);
    oval(ctx, LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, p.water);
    for (const t of TREES) oval(ctx, t.x, t.y - 30, 34, 34, shade(p.leaves[0], -0.1));
    const mark = (at: Point, color: string, size = 60) => box(ctx, at.x - size, at.y - size * 1.4, size * 2, size * 1.4, 18, color);
    HOUSES.forEach((h, i) => mark(h, game.houses.some(x => x.slot === i) ? "#ffffff" : "#b9b4c4"));
    mark(HOME, COLORS[game.save.roof], 72);
    mark(MARKET, "#f0447c");
    mark(ARCADE, "#6b5cff", 72);
    mark(PETS, "#e0693f");
    for (const f of game.folk) if (f.place !== "shop") oval(ctx, f.x, f.y, 26, 26, "#34c759");
    oval(ctx, game.me.x, game.me.y, 44, 44, "#ffffff");
    oval(ctx, game.me.x, game.me.y, 32, 32, "#ff375f");
}
