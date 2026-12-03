/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { drawAvatar, drawPet, heart, Pose, star } from "../avatar/drawAvatar";
import { Avatar, COLORS } from "../avatar/options";
import { NEW_DRAW, NEW_SIZES } from "./drawItems";
import { ItemId, ITEMS, Placed, Room } from "./room";

type Ctx = CanvasRenderingContext2D;

export const ROOM_W = 720;
export const ROOM_H = 460;
const WALL = 285;

export const shade = (hex: string, amount: number) => {
    const to = amount < 0 ? 0 : 255, p = Math.abs(amount);
    return "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - p) + to * p).toString(16).padStart(2, "0")).join("");
};

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[], color: string | CanvasGradient) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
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

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color + Math.round(alpha * 255).toString(16).padStart(2, "0"));
    g.addColorStop(1, color + "00");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const shadow = (ctx: Ctx, rx: number, ry = rx * 0.2) => oval(ctx, 0, 2, rx, ry, "rgb(0 0 0 / 0.2)");

/** Everything stands on, or hangs around, 0, 0 */
const OLD_DRAW: Record<string, (ctx: Ctx, c: string, time: number) => void> = {
    bed(ctx, c) {
        shadow(ctx, 82, 14);
        box(ctx, -80, -74, 160, 46, 14, "#8a6248");
        box(ctx, -80, -44, 160, 40, 10, "#f4f1f8");
        box(ctx, -80, -36, 160, 34, 10, c);
        box(ctx, -80, -12, 160, 10, 4, shade(c, -0.18));
        for (const x of [-64, 8]) box(ctx, x, -60, 56, 24, 11, "#ffffff");
        for (const x of [-74, 66]) box(ctx, x, -6, 8, 10, 2, "#6b4a35");
    },
    sofa(ctx, c) {
        shadow(ctx, 84, 13);
        box(ctx, -72, -72, 144, 52, 18, shade(c, -0.1));
        box(ctx, -82, -50, 164, 44, 16, c);
        box(ctx, -60, -46, 58, 26, 9, shade(c, 0.12));
        box(ctx, 2, -46, 58, 26, 9, shade(c, 0.12));
        for (const x of [-70, 60]) box(ctx, x, -8, 10, 10, 3, "#5a4030");
    },
    armchair(ctx, c) {
        shadow(ctx, 46, 10);
        box(ctx, -34, -78, 68, 58, 20, shade(c, -0.1));
        box(ctx, -44, -48, 88, 42, 15, c);
        box(ctx, -26, -46, 52, 24, 9, shade(c, 0.12));
        for (const x of [-34, 26]) box(ctx, x, -8, 8, 10, 3, "#5a4030");
    },
    desk(ctx, c, time) {
        shadow(ctx, 78, 12);
        for (const x of [-66, 56]) box(ctx, x, -46, 10, 48, 3, shade(c, -0.3));
        box(ctx, -74, -56, 148, 14, 5, c);
        box(ctx, -30, -112, 76, 48, 7, "#1d1b26");
        box(ctx, -25, -107, 66, 38, 4, `hsl(${(time * 20) % 360} 60% 56%)`);
        box(ctx, 3, -64, 10, 9, 1, "#2b2836");
        box(ctx, -62, -62, 24, 6, 2, "#d9d6e2");
        oval(ctx, 58, -62, 7, 5, "#f0447c");
    },
    books(ctx, c) {
        shadow(ctx, 52, 10);
        box(ctx, -50, -146, 100, 148, 8, shade(c, -0.1));
        for (let r = 0; r < 4; r++) {
            box(ctx, -43, -139 + r * 35, 86, 29, 3, shade(c, -0.4));
            for (let i = 0; i < 8 - r % 3; i++) box(ctx, -40 + i * 10, -137 + r * 35 + (i * 7 + r * 5) % 8, 8, 27 - (i * 7 + r * 5) % 8, 1.5, COLORS[8 + (i * 3 + r * 5) % 9]);
        }
    },
    tv(ctx, c, time) {
        shadow(ctx, 70, 11);
        box(ctx, -64, -36, 128, 34, 7, shade(c, -0.2));
        box(ctx, -56, -118, 112, 74, 8, "#17151f");
        const g = ctx.createLinearGradient(-50, -112, 50, -50);
        g.addColorStop(0, `hsl(${(time * 30) % 360} 70% 60%)`);
        g.addColorStop(1, `hsl(${(time * 30 + 120) % 360} 70% 50%)`);
        box(ctx, -51, -113, 102, 62, 5, g);
        box(ctx, -10, -46, 20, 12, 2, "#17151f");
    },
    lamp(ctx, c) {
        shadow(ctx, 22, 7);
        oval(ctx, 0, -2, 20, 6, "#4a4658");
        box(ctx, -3, -110, 6, 108, 3, "#4a4658");
        glow(ctx, 0, -116, 80, "#ffd98a", 0.4);
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-18, -140);
        ctx.lineTo(18, -140);
        ctx.lineTo(30, -102);
        ctx.lineTo(-30, -102);
        ctx.closePath();
        ctx.fill();
    },
    plant(ctx, c, time) {
        shadow(ctx, 26, 7);
        for (let i = 0; i < 7; i++) {
            ctx.save();
            ctx.translate(0, -34);
            ctx.rotate((i - 3) * 0.42 + Math.sin(time * 0.8 + i) * 0.02);
            oval(ctx, 0, -32, 9, 32, i % 2 ? c : shade(c, -0.16));
            ctx.restore();
        }
        box(ctx, -20, -36, 40, 36, [4, 4, 12, 12], "#e0875a");
        box(ctx, -23, -40, 46, 10, 4, "#c9714a");
    },
    cactus(ctx, c) {
        shadow(ctx, 22, 6);
        box(ctx, -11, -84, 22, 60, 11, c);
        box(ctx, -30, -66, 14, 30, 7, c);
        box(ctx, -26, -46, 22, 12, 6, c);
        box(ctx, 16, -74, 14, 30, 7, c);
        box(ctx, 6, -54, 22, 12, 6, c);
        oval(ctx, 0, -86, 6, 5, "#ff9ec2");
        box(ctx, -18, -30, 36, 30, [4, 4, 10, 10], "#d9a06a");
    },
    beanbag(ctx, c) {
        shadow(ctx, 44, 10);
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-44, -6);
        ctx.bezierCurveTo(-52, -40, -26, -66, 4, -64);
        ctx.bezierCurveTo(40, -62, 50, -30, 44, -6);
        ctx.bezierCurveTo(26, 4, -26, 4, -44, -6);
        ctx.fill();
        oval(ctx, 4, -38, 26, 15, shade(c, 0.14));
    },
    table(ctx, c) {
        shadow(ctx, 54, 10);
        box(ctx, -6, -44, 12, 44, 3, shade(c, -0.3));
        oval(ctx, 0, -2, 24, 6, shade(c, -0.3));
        oval(ctx, 0, -44, 54, 15, shade(c, -0.12));
        oval(ctx, 0, -48, 54, 15, c);
        oval(ctx, -14, -54, 8, 4, "#ffffff");
        box(ctx, -22, -66, 16, 12, [3, 3, 6, 6], "#ffffff");
        oval(ctx, 20, -52, 14, 5, "#f4e3b2");
    },
    arcade(ctx, c, time) {
        shadow(ctx, 34, 8);
        box(ctx, -30, -136, 60, 138, 10, shade(c, -0.2));
        box(ctx, -26, -132, 52, 18, 6, c);
        box(ctx, -22, -106, 44, 40, 6, "#14121c");
        box(ctx, -18 + (time * 16) % 30, -92 + Math.sin(time * 3) * 9, 8, 8, 2, c);
        box(ctx, -26, -58, 52, 12, 5, shade(c, 0.2));
        oval(ctx, -12, -58, 5, 5, "#ff375f");
        oval(ctx, 8, -56, 4, 4, "#ffd60a");
    },
    guitar(ctx, c) {
        shadow(ctx, 26, 6);
        ctx.save();
        ctx.rotate(0.16);
        box(ctx, -4, -130, 8, 80, 2, "#6b4a35");
        box(ctx, -7, -140, 14, 16, 3, "#4a3426");
        oval(ctx, 0, -24, 25, 24, c);
        oval(ctx, 0, -54, 18, 17, c);
        oval(ctx, 0, -42, 8, 8, "#2a1f18");
        for (const x of [-2, 0, 2]) line(ctx, "rgb(255 255 255 / 0.7)", 0.8, () => {
            ctx.moveTo(x, -128);
            ctx.lineTo(x, -18);
        });
        ctx.restore();
    },
    fish(ctx, c, time) {
        shadow(ctx, 58, 10);
        box(ctx, -52, -34, 104, 36, 6, shade(c, -0.3));
        box(ctx, -56, -104, 112, 70, 8, "#8fd3f5");
        box(ctx, -52, -48, 104, 12, 3, "#e8d3a2");
        for (let i = 0; i < 3; i++) {
            const t = time * (0.5 + i * 0.16) + i * 2, x = Math.sin(t) * 34, dir = Math.cos(t) < 0 ? -1 : 1, y = -88 + i * 13 + Math.sin(time * 2 + i) * 2;
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(dir, 1);
            oval(ctx, 0, 0, 8, 5, ["#ff7a3d", "#ffd23d", "#f0447c"][i]);
            ctx.beginPath();
            ctx.moveTo(-6, 0);
            ctx.lineTo(-13, -5);
            ctx.lineTo(-13, 5);
            ctx.fill();
            oval(ctx, 4, -1, 1.2, 1.2, "#1d1b26");
            ctx.restore();
        }
        line(ctx, "rgb(255 255 255 / 0.5)", 3, () => {
            ctx.moveTo(-46, -96);
            ctx.lineTo(-46, -66);
        });
    },
    gift(ctx, c) {
        shadow(ctx, 30, 7);
        box(ctx, -26, -44, 52, 44, 5, c);
        box(ctx, -30, -52, 60, 14, 4, shade(c, 0.12));
        box(ctx, -6, -52, 12, 52, 0, "#ffffff");
        for (const s of [-1, 1]) oval(ctx, s * 11, -59, 11, 7, "#ffffff");
    },
    fireplace(ctx, c, time) {
        shadow(ctx, 70, 10);
        box(ctx, -66, -118, 132, 120, 6, shade(c, -0.1));
        box(ctx, -76, -126, 152, 18, 5, shade(c, -0.3));
        box(ctx, -40, -84, 80, 84, [40, 40, 0, 0], "#1b1512");
        glow(ctx, 0, -20, 90, "#ff9f3a", 0.45 + Math.sin(time * 7) * 0.05);
        ([["#ff6a2b", 24, 52], ["#ffa52e", 16, 38], ["#ffe08a", 9, 22]] as const).forEach(([f, w, h], i) => {
            const tall = h + Math.sin(time * 8 + i) * 5;
            ctx.fillStyle = f;
            ctx.beginPath();
            ctx.moveTo(-w, -2);
            ctx.quadraticCurveTo(-w, -tall * 0.6, Math.sin(time * 5 + i) * 4, -tall);
            ctx.quadraticCurveTo(w, -tall * 0.6, w, -2);
            ctx.fill();
        });
    },
    roundRug(ctx, c) {
        oval(ctx, 0, 0, 120, 36, c);
        oval(ctx, 0, 0, 98, 29, shade(c, 0.22));
        oval(ctx, 0, 0, 74, 22, c);
    },
    rug(ctx, c) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-110, -28);
        ctx.lineTo(110, -28);
        ctx.lineTo(136, 28);
        ctx.lineTo(-136, 28);
        ctx.fill();
        for (let i = 0; i < 4; i++) {
            const y = -20 + i * 14, w = 114 + i * 6.4;
            line(ctx, "rgb(255 255 255 / 0.4)", 3, () => {
                ctx.moveTo(-w, y);
                ctx.lineTo(w, y);
            });
        }
    },
    heartRug(ctx, c) {
        ctx.save();
        ctx.scale(1, 0.36);
        heart(ctx, 0, 4, 72, c);
        heart(ctx, 0, 0, 52, shade(c, 0.22));
        ctx.restore();
    },
    window(ctx, c, time) {
        box(ctx, -54, -60, 108, 120, 8, c);
        // The light chosen for the room, or else the time of day
        const h = new Date().getHours(), sky = roomLight ?? (h < 7 || h >= 20 ? 4 : 0), night = sky === 4 || sky === 3;
        const [top, bottom] = ([["#7cc4ff", "#d6f0ff"], ["#ff8a5c", "#ffd39a"], ["#ff7fb0", "#ffd0e2"], ["#283f8f", "#6f8fd8"], ["#16204a", "#3a3f7a"]] as const)[sky] ?? ["#7cc4ff", "#d6f0ff"];
        const g = ctx.createLinearGradient(0, -52, 0, 52);
        g.addColorStop(0, top);
        g.addColorStop(1, bottom);
        box(ctx, -46, -52, 92, 104, 4, g);
        if (sky === 1 || sky === 2) oval(ctx, -14, 30, 16, 16, sky === 1 ? "#ffcf5c" : "#fff0f6");
        if (night) {
            oval(ctx, 20, -28, 12, 12, "#fff3c4");
            for (let i = 0; i < 7; i++) oval(ctx, -36 + (i * 37) % 76, -40 + (i * 23) % 60, 1.4, 1.4, `rgb(255 255 255 / ${0.5 + 0.5 * Math.sin(time * 2 + i)})`);
        } else for (const [x, y] of [[-16, -24], [14, 4]]) {
            const dx = Math.sin(time * 0.3 + x) * 10;
            oval(ctx, x + dx, y, 17, 7, "rgb(255 255 255 / 0.9)");
            oval(ctx, x + dx + 6, y - 5, 9, 8, "rgb(255 255 255 / 0.9)");
        }
        box(ctx, -3, -52, 6, 104, 0, c);
        box(ctx, -46, -3, 92, 6, 0, c);
    },
    posterHeart(ctx, c) {
        box(ctx, -32, -44, 64, 88, 4, "#fffdfa");
        box(ctx, -27, -39, 54, 78, 2, shade(c, 0.55));
        heart(ctx, 0, 0, 20, c);
    },
    posterStar(ctx, c) {
        box(ctx, -32, -44, 64, 88, 4, "#fffdfa");
        box(ctx, -27, -39, 54, 78, 2, "#1f1c3a");
        star(ctx, 0, 0, 22, c);
    },
    posterMusic(ctx, c) {
        box(ctx, -32, -44, 64, 88, 4, "#fffdfa");
        box(ctx, -27, -39, 54, 78, 2, c);
        ctx.fillStyle = "#ffffff";
        ctx.font = "44px Segoe UI Symbol, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("♫", 0, 2);
    },
    clock(ctx, c) {
        oval(ctx, 0, 0, 30, 30, c);
        oval(ctx, 0, 0, 25, 25, "#ffffff");
        const d = new Date(), m = d.getMinutes() / 60, h = (d.getHours() % 12 + m) / 12;
        for (const [a, l, w] of [[h, 13, 4], [m, 19, 2.6]]) line(ctx, "#25222f", w, () => {
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.sin(a * Math.PI * 2) * l, -Math.cos(a * Math.PI * 2) * l);
        });
    },
    neonHeart(ctx, c, time) {
        glow(ctx, 0, 0, 90, c, 0.4 + Math.sin(time * 3) * 0.05);
        ctx.save();
        ctx.scale(3.4, 3.4);
        for (const [color, w] of [[c, 2.4], ["#ffffff", 0.9]] as const) line(ctx, color, w, () => {
            ctx.moveTo(0, 9);
            ctx.bezierCurveTo(-16, -3, -8, -14, 0, -5);
            ctx.bezierCurveTo(8, -14, 16, -3, 0, 9);
        });
        ctx.restore();
    },
    neonBolt(ctx, c, time) {
        glow(ctx, 0, 0, 90, c, 0.4 + Math.sin(time * 4) * 0.06);
        for (const [color, w] of [[c, 8], ["#ffffff", 3]] as const) line(ctx, color, w, () => {
            ctx.moveTo(10, -40);
            ctx.lineTo(-18, 6);
            ctx.lineTo(4, 6);
            ctx.lineTo(-8, 42);
        });
    },
    wallShelf(ctx, c) {
        box(ctx, -56, 0, 112, 11, 4, c);
        oval(ctx, -34, -14, 11, 14, "#e0875a");
        for (let i = 0; i < 4; i++) box(ctx, -10 + i * 10, -30 + i % 2 * 5, 8, 30 - i % 2 * 5, 1.5, COLORS[8 + i * 2]);
        star(ctx, 42, -12, 13, "#ffd23d");
    },
    mirror(ctx, c) {
        oval(ctx, 0, 0, 32, 46, c);
        oval(ctx, 0, 0, 26, 40, "#d5e6f2");
        line(ctx, "rgb(255 255 255 / 0.9)", 4, () => {
            ctx.moveTo(-12, 12);
            ctx.lineTo(8, -20);
        });
    },
    lights(ctx, c, time) {
        line(ctx, "rgb(40 36 52 / 0.7)", 2, () => {
            ctx.moveTo(-170, -10);
            ctx.quadraticCurveTo(-85, 34, 0, -4);
            ctx.quadraticCurveTo(85, 34, 170, -10);
        });
        for (let i = 0; i < 13; i++) {
            const x = -156 + i * 26, y = 8 + Math.abs(Math.sin(i / 12 * Math.PI * 2)) * 10;
            const on = 0.55 + 0.45 * Math.sin(time * 2.4 + i * 1.3);
            const color = i % 3 === 0 ? c : ["#ffd98a", "#8ad0ff"][i % 2];
            glow(ctx, x, y + 4, 20, color, 0.5 * on);
            oval(ctx, x, y + 4, 4.5, 6, color);
        }
    },
    disco(ctx, c, time) {
        line(ctx, "#3a3648", 2, () => {
            ctx.moveTo(0, -60);
            ctx.lineTo(0, -26);
        });
        for (let i = 0; i < 6; i++) {
            ctx.save();
            ctx.rotate(time * 0.5 + i * Math.PI / 3);
            const g = ctx.createLinearGradient(0, 0, 220, 0);
            g.addColorStop(0, COLORS[8 + i * 1.5 | 0] + "66");
            g.addColorStop(1, COLORS[8 + i * 1.5 | 0] + "00");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(220, -26);
            ctx.lineTo(220, 26);
            ctx.fill();
            ctx.restore();
        }
        oval(ctx, 0, 0, 28, 28, shade(c, 0.35));
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y < 7) box(ctx, x * 10 - 4, y * 10 - 4, 8, 8, 1, `rgb(255 255 255 / ${0.15 + 0.35 * Math.abs(Math.sin(time * 2 + x * 2 + y))})`);
    },
    trophy(ctx) {
        shadow(ctx, 26, 6);
        box(ctx, -20, -14, 40, 14, 3, "#5a4030");
        box(ctx, -5, -32, 10, 20, 2, "#e0a423");
        for (const s of [-1, 1]) line(ctx, "#e0a423", 5, () => ctx.arc(s * 24, -62, 11, 0, 7));
        ctx.fillStyle = "#ffc93d";
        ctx.beginPath();
        ctx.moveTo(-25, -82);
        ctx.lineTo(25, -82);
        ctx.bezierCurveTo(24, -44, 10, -32, 0, -32);
        ctx.bezierCurveTo(-10, -32, -24, -44, -25, -82);
        ctx.fill();
        star(ctx, 0, -62, 10, "#fff3c4");
    },
    throne(ctx, c) {
        shadow(ctx, 48, 10);
        box(ctx, -38, -132, 76, 112, [22, 22, 6, 6], "#e0a423");
        box(ctx, -30, -122, 60, 80, [16, 16, 4, 4], c);
        box(ctx, -46, -46, 92, 42, 10, "#e0a423");
        box(ctx, -36, -44, 72, 22, 7, shade(c, 0.12));
        for (const x of [-32, 0, 32]) oval(ctx, x, -136 - (x === 0 ? 8 : 0), 7, 7, "#ff375f");
    }
};

const DRAW = { ...OLD_DRAW, ...NEW_DRAW } as Record<ItemId, (ctx: Ctx, c: string, time: number) => void>;

export function getPosition({ type, x, y }: Placed) {
    const { kind } = ITEMS[type];
    const px = 40 + x / 35 * (ROOM_W - 80);
    if (kind === "ceiling") return { x: px, y: 26 + y / 35 * 70 };
    if (kind === "wall") return { x: px, y: 60 + y / 35 * 160 };
    return { x: px, y: WALL + 14 + y / 35 * (ROOM_H - WALL - 30) };
}

export function toGrid(kind: string, px: number, py: number) {
    const x = (px - 40) / (ROOM_W - 80) * 35;
    const y = kind === "ceiling" ? (py - 26) / 70 * 35 : kind === "wall" ? (py - 60) / 160 * 35 : (py - WALL - 14) / (ROOM_H - WALL - 30) * 35;
    return { x, y };
}

/** A pattern over the wall color, a bit lighter or darker than it */
function wallpaper(ctx: Ctx, pattern: number, wall: string) {
    if (!pattern) return;
    const ink = shade(wall, -0.1), light = shade(wall, 0.22);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, ROOM_W, WALL - 12);
    ctx.clip();
    for (let y = 0, row = 0; y < WALL; y += 40, row++) for (let x = (row % 2) * 20; x < ROOM_W + 40; x += 40) {
        if (pattern === 2) oval(ctx, x, y + 20, 4, 4, light);
        else if (pattern === 3) heart(ctx, x, y + 20, 6, light);
        else if (pattern === 4) star(ctx, x, y + 20, 5, light);
        else if (pattern === 8 && row % 2 === 0 && x % 120 < 40) {
            oval(ctx, x, y + 22, 22, 8, light);
            oval(ctx, x + 10, y + 16, 12, 9, light);
        }
    }
    if (pattern === 1) for (let x = 0; x < ROOM_W; x += 36) box(ctx, x, 0, 16, WALL, 0, ink);
    if (pattern === 5) for (let y = 0; y < WALL; y += 30) for (let x = (y / 30) % 2 * 30; x < ROOM_W; x += 60) box(ctx, x, y, 30, 30, 0, ink);
    if (pattern === 6) for (let y = 0, row = 0; y < WALL; y += 24, row++) for (let x = row % 2 ? -26 : 0; x < ROOM_W; x += 52) {
        box(ctx, x + 1.5, y + 1.5, 49, 21, 2, row % 3 ? ink : shade(wall, -0.16));
    }
    if (pattern === 7) {
        box(ctx, 0, WALL * 0.5, ROOM_W, WALL * 0.5, 0, shade(wall, -0.12));
        for (let x = 0; x < ROOM_W; x += 48) box(ctx, x, WALL * 0.5, 3, WALL * 0.5, 0, shade(wall, -0.22));
        box(ctx, 0, WALL * 0.5 - 6, ROOM_W, 8, 0, light);
    }
    ctx.restore();
}

function floor(ctx: Ctx, style: number) {
    const base = ["#d9a873", "#7a5238", "#c9bfd6", "#e9eef2", "#79c56f", "#dfeafc", "#eceaf0", "#f4f1f8", "#f6b3cf", "#a9a7ad", "#eacda4"][style] ?? "#d9a873";
    ctx.fillStyle = base;
    ctx.fillRect(0, WALL, ROOM_W, ROOM_H - WALL);
    if (style === 6) for (let i = 0; i < 9; i++) line(ctx, "rgb(150 150 170 / 0.28)", 1.5, () => {
        const x = (i * 157) % ROOM_W;
        ctx.moveTo(x, WALL + 8);
        ctx.bezierCurveTo(x + 40, WALL + 50, x - 20, WALL + 100, x + 60, ROOM_H);
    });
    if (style === 7) {
        // A checkered floor, with rows getting bigger towards the front
        let y = WALL;
        for (let row = 0; y < ROOM_H; row++) {
            const h = 14 + row * 5, size = 48 + row * 14;
            for (let k = -1; k * size < ROOM_W + size; k++) if ((k + row) % 2) box(ctx, k * size + (ROOM_W % size) / 2, y, size, h, 0, "#2b2838");
            y += h;
        }
    }
    if (style === 8) for (let i = 0; i < 40; i++) oval(ctx, (i * 97) % ROOM_W, WALL + 14 + (i * 53) % 160, 3, 2, "rgb(255 255 255 / 0.35)");
    if (style === 9) for (let i = 0; i < 4; i++) line(ctx, "rgb(0 0 0 / 0.08)", 1.5, () => {
        ctx.moveTo(0, WALL + 22 + i * i * 12);
        ctx.lineTo(ROOM_W, WALL + 22 + i * i * 12);
    });
    if (style < 2 || style === 10) for (let i = 0; i < 6; i++) {
        const y = WALL + i * i * 5.4;
        line(ctx, "rgb(0 0 0 / 0.1)", 1.5, () => {
            ctx.moveTo(0, y);
            ctx.lineTo(ROOM_W, y);
        });
        for (let k = 0; k < 5; k++) line(ctx, "rgb(0 0 0 / 0.07)", 1.5, () => {
            ctx.moveTo(60 + k * 160 + i % 2 * 80, y);
            ctx.lineTo(60 + k * 160 + i % 2 * 80, y + i * 10 + 6);
        });
    }
    if (style === 3) {
        for (let i = -8; i < 9; i++) line(ctx, "rgb(0 0 0 / 0.08)", 1.5, () => {
            ctx.moveTo(ROOM_W / 2 + i * 60, WALL);
            ctx.lineTo(ROOM_W / 2 + i * 120, ROOM_H);
        });
        for (let i = 0; i < 6; i++) line(ctx, "rgb(0 0 0 / 0.08)", 1.5, () => {
            ctx.moveTo(0, WALL + i * i * 6);
            ctx.lineTo(ROOM_W, WALL + i * i * 6);
        });
    }
    if (style === 4) for (let i = 0; i < 60; i++) line(ctx, "rgb(30 110 40 / 0.4)", 2, () => {
        const x = (i * 97) % ROOM_W, y = WALL + 12 + (i * 53) % 150;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3, y - 8);
    });
    if (style === 5) for (let i = 0; i < 14; i++) oval(ctx, (i * 131) % ROOM_W, WALL + 20 + (i * 47) % 150, 60, 18, "rgb(255 255 255 / 0.8)");
}

export interface Guest {
    avatar: Avatar;
    x: number;
    y: number;
    /** How far up from the floor, for somebody on a seat */
    lift?: number;
    pose?: Partial<Pose>;
    name?: string;
    /** A ring of light on the floor, for whoever talks */
    glow?: boolean;
    /** How well the name can be seen, from 0 to 1 */
    fade?: number;
}

/** Draws at 0, 0 in a size of ROOM_W by ROOM_H */
/** The light of the room being drawn, for the window. Null outside of a room */
let roomLight: number | null = null;

export function drawRoom(ctx: Ctx, room: Room, time: number, guests: Guest[] = [], selected = -1) {
    roomLight = room.light;
    const wall = COLORS[room.wall];
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, ROOM_W, ROOM_H);
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, 0, WALL);
    g.addColorStop(0, shade(wall, 0.12));
    g.addColorStop(1, shade(wall, -0.06));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ROOM_W, WALL);
    wallpaper(ctx, room.pattern ?? 0, wall);
    floor(ctx, room.floor);
    box(ctx, 0, WALL - 12, ROOM_W, 14, 0, "rgb(255 255 255 / 0.75)");

    const paint = (item: Placed, i: number) => {
        const { x, y } = getPosition(item);
        ctx.save();
        ctx.translate(x, y);
        // Things further back are a bit smaller
        const { kind } = ITEMS[item.type];
        const size = kind === "floor" ? 0.86 + item.y / 35 * 0.22 : 1;
        ctx.scale(size * (item.flip ? -1 : 1), size);
        DRAW[ITEMS[item.type].id](ctx, COLORS[item.color], time);
        if (i === selected) {
            const b = getBounds(item);
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 6]);
            ctx.strokeRect(b.x, b.y, b.w, b.h);
            ctx.setLineDash([]);
        }
        ctx.restore();
    };
    const all = room.items.map((item, i) => ({ item, i, kind: ITEMS[item.type].kind }));
    for (const kind of ["wall", "rug"] as const) for (const { item, i } of all.filter(a => a.kind === kind)) paint(item, i);
    const standing: [number, () => void][] = [
        ...all.filter(a => a.kind === "floor").map(({ item, i }): [number, () => void] => [getPosition(item).y, () => paint(item, i)]),
        ...guests.map((guest): [number, () => void] => [guest.y, () => {
            ctx.save();
            ctx.translate(guest.x, guest.y);
            ctx.scale(1.25, 1.25);
            if (guest.glow) {
                const size = 1 + Math.sin(time * 6) * 0.06;
                oval(ctx, 0, 1, 34 * size, 11 * size, "rgb(70 230 130 / 0.35)");
                oval(ctx, 0, 1, 27 * size, 8.5 * size, "rgb(70 230 130 / 0.5)");
            }
            if (!guest.lift) oval(ctx, 0, 1, 20, 6, "rgb(0 0 0 / 0.2)");

            if (guest.avatar.pet) {
                ctx.save();
                ctx.translate(38 * (guest.pose?.facing ?? 1), 2);
                drawPet(ctx, guest.avatar.pet, time);
                ctx.restore();
            }
            ctx.translate(0, -(guest.lift ?? 0) / 1.25);
            drawAvatar(ctx, guest.avatar, { time, ...guest.pose });
            ctx.restore();
            if (!guest.name) return;
            ctx.globalAlpha = guest.fade ?? 1;
            ctx.font = '600 15px "Segoe UI Variable", "Segoe UI", sans-serif';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const w = ctx.measureText(guest.name).width + 20;
            box(ctx, guest.x - w / 2, guest.y + 10, w, 24, 12, "rgb(14 12 20 / 0.78)");
            ctx.fillStyle = "#ffffff";
            ctx.fillText(guest.name, guest.x, guest.y + 22.5);
            ctx.globalAlpha = 1;
        }])
    ];
    for (const [, p] of standing.sort((a, b) => a[0] - b[0])) p();
    for (const { item, i } of all.filter(a => a.kind === "ceiling")) paint(item, i);

    lighting(ctx, room, time);
    roomLight = null;
    ctx.restore();
}

/** What gives off light, around where it stands: x, y, how far, color. Null takes the item's own color */
const LIGHTS: Partial<Record<string, [x: number, y: number, r: number, color: string | null][]>> = {
    lamp: [[0, -112, 170, "#ffd98a"]],
    lights: Array.from({ length: 7 }, (_, i): [number, number, number, string] => [-150 + i * 50, 14, 70, "#ffd98a"]),
    lanterns: Array.from({ length: 6 }, (_, i): [number, number, number, string | null] => [-125 + i * 50, 26, 70, i % 2 ? null : "#ffd98a"]),
    chandelier: [[0, 10, 210, "#ffe7a8"]],
    fan: [[0, 8, 120, "#ffe7a8"]],
    disco: [[0, 0, 170, null]],
    neonHeart: [[0, 0, 130, null]],
    neonBolt: [[0, 0, 130, null]],
    fireplace: [[0, -30, 220, "#ff9f3a"]],
    tv: [[0, -82, 130, "#9cc8ff"]],
    wallTv: [[0, 0, 130, "#9cc8ff"]],
    desk: [[8, -88, 100, "#9cc8ff"]],
    gamingPc: [[0, -90, 130, "#8a6bff"]],
    arcade: [[0, -86, 110, null]],
    fish: [[0, -70, 110, "#8fd3f5"]],
    candles: [[0, -50, 120, "#ffcf7a"]],
    lavaLamp: [[0, -56, 110, null]],
    moonLamp: [[0, 0, 140, "#fff3c4"]],
    starDecals: [[0, 0, 90, "#fff3c4"]],
    xmasTree: [[0, -70, 130, "#ffd23d"]],
    vanity: [[0, -106, 110, "#fff3c4"]]
};

/**
 * The room gets darker or colored with its light, but everything that gives off light keeps shining,
 * so lamps light up the room around them instead of going dark with it
 */
function lighting(ctx: Ctx, room: Room, time: number) {
    const mood = (["", "#ffcf9e", "#ffc0dc", "#b0c4ff", "#4a4f92"] as const)[room.light];
    if (!mood) return;
    // How much the lights show, the darker it gets the more
    const strength = [0, 0.32, 0.3, 0.42, 0.62][room.light];
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = mood;
    ctx.fillRect(0, 0, ROOM_W, ROOM_H);
    ctx.globalCompositeOperation = "lighter";
    for (const item of room.items) {
        const sources = LIGHTS[ITEMS[item.type].id];
        if (!sources) continue;
        const pos = getPosition(item), { kind } = ITEMS[item.type], size = kind === "floor" ? 0.86 + item.y / 35 * 0.22 : 1, dir = item.flip ? -1 : 1;
        for (const [dx, dy, radius, color] of sources) {
            const x = pos.x + dx * size * dir, y = pos.y + dy * size, r = radius * size;
            const hex = color ?? COLORS[item.color];
            // Flames flicker a little, everything else is steady
            const flicker = ITEMS[item.type].id === "fireplace" || ITEMS[item.type].id === "candles" ? 0.9 + 0.1 * Math.sin(time * 9 + x) : 1;
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, hex + Math.round(Math.min(1, strength * flicker) * 255).toString(16).padStart(2, "0"));
            g.addColorStop(0.45, hex + Math.round(Math.min(1, strength * flicker * 0.35) * 255).toString(16).padStart(2, "0"));
            g.addColorStop(1, hex + "00");
            ctx.fillStyle = g;
            ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
    }
    ctx.restore();
}

const OLD_SIZES: Partial<Record<string, [x: number, y: number, w: number, h: number]>> = {
    bed: [-84, -80, 168, 88], sofa: [-86, -78, 172, 86], armchair: [-48, -84, 96, 92], desk: [-78, -116, 156, 122], books: [-54, -150, 108, 156], tv: [-68, -122, 136, 128], lamp: [-32, -144, 64, 150], plant: [-46, -106, 92, 112], cactus: [-34, -94, 68, 100], beanbag: [-52, -68, 104, 74],
    table: [-58, -72, 116, 78], arcade: [-34, -140, 68, 146], guitar: [-34, -144, 72, 150], fish: [-60, -108, 120, 114], gift: [-34, -70, 68, 76], fireplace: [-80, -130, 160, 136], roundRug: [-122, -38, 244, 76], rug: [-138, -30, 276, 60], heartRug: [-96, -38, 192, 76], window: [-58, -64, 116, 128], lights: [-174, -16, 348, 52], disco: [-34, -62, 68, 96], trophy: [-40, -88, 80, 94], throne: [-50, -156, 100, 162], wallShelf: [-60, -36, 120, 52]
};

const SIZES: Partial<Record<string, [x: number, y: number, w: number, h: number]>> = { ...OLD_SIZES, ...NEW_SIZES };

/** In the item's own coordinates */
export function getBounds(item: Placed) {
    const [x, y, w, h] = SIZES[ITEMS[item.type].id] ?? [-40, -50, 80, 100];
    return { x, y, w, h };
}

/** Whatever is on top at this point, or -1 */
export function itemAt(room: Room, px: number, py: number) {
    const order: Record<string, number> = { ceiling: 3, floor: 2, wall: 1, rug: 0 };
    return room.items
        .map((item, i) => ({ item, i, kind: ITEMS[item.type].kind as string, pos: getPosition(item) }))
        .sort((a, b) => order[b.kind] - order[a.kind] || b.pos.y - a.pos.y)
        .find(({ item, kind, pos }) => {
            const size = kind === "floor" ? 0.86 + item.y / 35 * 0.22 : 1, b = getBounds(item);
            const x = (px - pos.x) / size * (item.flip ? -1 : 1), y = (py - pos.y) / size;
            return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
        })?.i ?? -1;
}

/** One item on its own, for the list of things to add */
export function drawItem(canvas: HTMLCanvasElement, type: number, color: number) {
    const ctx = canvas.getContext("2d")!;
    const b = getBounds({ type, x: 0, y: 0, color, flip: false });
    const scale = Math.min(canvas.width / (b.w + 16), canvas.height / (b.h + 16));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2 - (b.x + b.w / 2) * scale, canvas.height / 2 - (b.y + b.h / 2) * scale);
    ctx.scale(scale, scale);
    DRAW[ITEMS[type].id](ctx, COLORS[color], 1);
}
