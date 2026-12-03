/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { heart, star } from "../avatar/drawAvatar";

/*
 * The things added to the shop later. Each one stands on, or hangs around, 0, 0, in the color that was picked.
 */

type Ctx = CanvasRenderingContext2D;
type Draw = (ctx: Ctx, c: string, time: number) => void;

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

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, rotation = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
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
const WOOD = "#9a6a45", DARK_WOOD = "#6b4a35";

function legs(ctx: Ctx, xs: number[], top: number, color = DARK_WOOD, w = 6) {
    for (const x of xs) box(ctx, x - w / 2, top, w, -top + 2, 2, color);
}

export const NEW_DRAW: Record<string, Draw> = {
    gamingChair(ctx, c) {
        shadow(ctx, 34, 8);
        line(ctx, "#2b2838", 4, () => {
            for (const a of [-1, -0.3, 0.3, 1]) {
                ctx.moveTo(0, -6);
                ctx.lineTo(a * 26, 0);
            }
        });
        box(ctx, -3, -30, 6, 26, 2, "#2b2838");
        box(ctx, -26, -112, 52, 70, [20, 20, 8, 8], "#22202c");
        box(ctx, -18, -106, 36, 56, [14, 14, 6, 6], c);
        box(ctx, -12, -100, 24, 10, 4, "#22202c");
        box(ctx, -30, -46, 60, 16, 7, "#22202c");
        box(ctx, -24, -44, 48, 9, 4, c);
        for (const s of [-1, 1]) box(ctx, s * 30 - 4, -66, 8, 24, 3, "#2b2838");
    },
    gamingPc(ctx, c, time) {
        shadow(ctx, 62, 10);
        legs(ctx, [-58, 58], -52, "#2b2838", 5);
        box(ctx, -64, -58, 128, 10, 4, "#2b2838");
        box(ctx, -40, -112, 70, 46, 6, "#17151f");
        const g = ctx.createLinearGradient(-36, -108, 26, -72);
        g.addColorStop(0, "#1b2a5a");
        g.addColorStop(1, "#3a1a5a");
        box(ctx, -36, -108, 62, 38, 3, g);
        for (let i = 0; i < 3; i++) box(ctx, -30, -100 + i * 9, 30 + i * 8, 3, 1, `hsl(${(time * 60 + i * 50) % 360} 80% 65%)`);
        box(ctx, -8, -66, 10, 8, 1, "#17151f");
        box(ctx, 36, -122, 22, 64, 4, "#17151f");
        box(ctx, 39, -118, 16, 56, 2, "#25222f");
        for (let i = 0; i < 3; i++) oval(ctx, 47, -108 + i * 16, 5, 5, `hsl(${(time * 80 + i * 90) % 360} 90% 60%)`);
        box(ctx, -34, -64, 40, 5, 2, c);
        oval(ctx, 18, -62, 6, 4, c);
    },
    dumbbells(ctx, c) {
        shadow(ctx, 40, 7);
        for (const dx of [-18, 16]) {
            box(ctx, dx - 14, -9, 28, 5, 2, "#8d93a3");
            for (const s of [-1, 1]) box(ctx, dx + s * 12 - 4, -15, 8, 17, 3, c);
        }
        box(ctx, -38, -34, 76, 5, 2, "#8d93a3");
        for (const s of [-1, 1]) box(ctx, s * 30 - 5, -44, 10, 25, 3, shade(c, -0.25));
    },
    punchingBag(ctx, c, time) {
        shadow(ctx, 26, 6);
        const swing = Math.sin(time * 1.2) * 0.05;
        line(ctx, "#5a5868", 3, () => {
            ctx.moveTo(0, -170);
            ctx.lineTo(0, -140);
        });
        ctx.save();
        ctx.translate(0, -140);
        ctx.rotate(swing);
        box(ctx, -20, 0, 40, 112, 18, c);
        box(ctx, -20, 22, 40, 8, 0, shade(c, -0.2));
        box(ctx, -20, 82, 40, 8, 0, shade(c, -0.2));
        oval(ctx, -8, 40, 5, 26, "rgb(255 255 255 / 0.18)");
        ctx.restore();
        box(ctx, -30, -178, 60, 10, 4, "#3a3848");
    },
    drums(ctx, c) {
        shadow(ctx, 64, 12);
        oval(ctx, 0, -34, 34, 32, shade(c, -0.15));
        oval(ctx, 0, -34, 26, 25, "#f4f1f8");
        oval(ctx, 0, -34, 9, 9, c);
        for (const [x, y, r] of [[-46, -52, 18], [46, -52, 18], [-26, -82, 14], [26, -82, 14]] as const) {
            box(ctx, x - r, y, r * 2, r * 0.8, 3, c);
            oval(ctx, x, y, r, r * 0.35, "#f4f1f8");
        }
        for (const s of [-1, 1]) {
            line(ctx, "#8d93a3", 2, () => {
                ctx.moveTo(s * 64, -2);
                ctx.lineTo(s * 64, -96);
            });
            oval(ctx, s * 64, -98, 20, 4, "#e0b54a");
        }
    },
    miniFridge(ctx, c) {
        shadow(ctx, 30, 7);
        box(ctx, -28, -84, 56, 84, 8, c);
        box(ctx, -28, -40, 56, 3, 0, shade(c, -0.2));
        box(ctx, 16, -76, 5, 26, 2, "#e8e8ef");
        box(ctx, 16, -32, 5, 20, 2, "#e8e8ef");
        oval(ctx, -10, -66, 7, 7, "#ffd23d");
        star(ctx, 2, -58, 6, "#ffffff");
    },
    canopyBed(ctx, c) {
        shadow(ctx, 90, 15);
        for (const x of [-84, 78]) box(ctx, x, -186, 6, 186, 2, "#f4e3d3");
        box(ctx, -90, -192, 180, 12, 6, "#f4e3d3");
        for (const s of [-1, 1]) {
            ctx.fillStyle = "rgb(255 255 255 / 0.55)";
            ctx.beginPath();
            ctx.moveTo(s * 90, -182);
            ctx.quadraticCurveTo(s * 70, -110, s * 86, -40);
            ctx.lineTo(s * 76, -40);
            ctx.quadraticCurveTo(s * 58, -110, s * 60, -182);
            ctx.fill();
        }
        box(ctx, -82, -78, 164, 48, 16, "#f4e3d3");
        box(ctx, -82, -46, 164, 40, 10, "#ffffff");
        box(ctx, -82, -38, 164, 34, 10, c);
        for (const x of [-66, 6]) box(ctx, x, -62, 58, 26, 12, "#ffffff");
        heart(ctx, 0, -58, 9, shade(c, -0.15));
    },
    vanity(ctx, c) {
        shadow(ctx, 50, 9);
        legs(ctx, [-40, 40], -46, shade(c, -0.3), 6);
        box(ctx, -48, -60, 96, 18, 6, c);
        box(ctx, -12, -54, 24, 6, 3, shade(c, -0.2));
        oval(ctx, 0, -106, 30, 38, "#e8cfa6");
        oval(ctx, 0, -106, 25, 33, "#dbe8f4");
        line(ctx, "rgb(255 255 255 / 0.9)", 3, () => {
            ctx.moveTo(-10, -96);
            ctx.lineTo(6, -122);
        });
        for (let i = 0; i < 7; i++) oval(ctx, Math.cos(-Math.PI + i * Math.PI / 6) * 34, -106 + Math.sin(-Math.PI + i * Math.PI / 6) * 42, 3, 3, "#fff3c4");
        box(ctx, 26, -72, 8, 12, 2, "#ff5c8f");
        box(ctx, 36, -70, 6, 10, 2, "#a05bff");
    },
    teddy(ctx, c) {
        shadow(ctx, 26, 6);
        for (const s of [-1, 1]) oval(ctx, s * 14, -8, 10, 8, shade(c, -0.1));
        oval(ctx, 0, -26, 22, 20, c);
        oval(ctx, 0, -22, 12, 11, shade(c, 0.35));
        for (const s of [-1, 1]) oval(ctx, s * 22, -32, 7, 11, shade(c, -0.1), s * 0.4);
        oval(ctx, 0, -56, 18, 16, c);
        for (const s of [-1, 1]) {
            oval(ctx, s * 15, -70, 7, 7, c);
            oval(ctx, s * 15, -70, 4, 4, shade(c, 0.35));
            oval(ctx, s * 6, -58, 2.2, 2.2, "#221f2b");
        }
        oval(ctx, 0, -51, 7, 5, shade(c, 0.35));
        oval(ctx, 0, -53, 2.6, 2, "#221f2b");
        heart(ctx, 0, -40, 6, "#ff5c8f");
    },
    heartChair(ctx, c) {
        shadow(ctx, 40, 8);
        legs(ctx, [-26, 26], -22, "#d8b4c8", 5);
        heart(ctx, 0, -64, 42, c);
        box(ctx, -38, -38, 76, 18, 9, shade(c, -0.1));
        heart(ctx, 0, -68, 22, shade(c, 0.25));
    },
    vase(ctx, c, time) {
        shadow(ctx, 18, 5);
        for (let i = 0; i < 5; i++) {
            const a = (i - 2) * 0.3 + Math.sin(time + i) * 0.02, x = Math.sin(a) * 34, y = -46 - Math.cos(a) * 30;
            line(ctx, "#4c9a4f", 2.4, () => {
                ctx.moveTo(0, -34);
                ctx.lineTo(x, y);
            });
            for (let k = 0; k < 5; k++) oval(ctx, x + Math.cos(k * 1.26) * 4.5, y + Math.sin(k * 1.26) * 4.5, 4, 4, ["#ff5c8f", "#ffd23d", "#ff9ec2", "#a05bff", "#ffffff"][i]);
            oval(ctx, x, y, 2.6, 2.6, "#ffb02e");
        }
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-9, -38);
        ctx.quadraticCurveTo(-20, -18, -12, 0);
        ctx.lineTo(12, 0);
        ctx.quadraticCurveTo(20, -18, 9, -38);
        ctx.fill();
    },
    floorMirror(ctx, c) {
        shadow(ctx, 30, 7);
        box(ctx, -26, -150, 52, 148, [26, 26, 6, 6], c);
        box(ctx, -20, -144, 40, 136, [20, 20, 4, 4], "#dbe8f4");
        line(ctx, "rgb(255 255 255 / 0.85)", 4, () => {
            ctx.moveTo(-8, -60);
            ctx.lineTo(10, -120);
        });
        for (const s of [-1, 1]) box(ctx, s * 18 - 3, -4, 6, 6, 2, shade(c, -0.3));
    },
    candles(ctx, c, time) {
        shadow(ctx, 28, 6);
        for (const [x, h] of [[-14, 34], [2, 50], [16, 26]] as const) {
            box(ctx, x - 6, -h, 12, h, 3, c);
            const f = Math.sin(time * 9 + x) * 1.2;
            glow(ctx, x, -h - 8, 22, "#ffcf7a", 0.45);
            oval(ctx, x + f * 0.4, -h - 7, 3.2, 6.5, "#ffb02e");
            oval(ctx, x + f * 0.4, -h - 5, 1.6, 3.4, "#fff3c4");
        }
    },
    singleBed(ctx, c) {
        shadow(ctx, 64, 12);
        box(ctx, -62, -70, 124, 42, 12, WOOD);
        box(ctx, -62, -42, 124, 38, 9, "#f4f1f8");
        box(ctx, -62, -34, 124, 32, 9, c);
        box(ctx, -62, -10, 124, 8, 3, shade(c, -0.18));
        box(ctx, -50, -58, 46, 22, 10, "#ffffff");
        for (const x of [-56, 50]) box(ctx, x, -4, 6, 8, 2, DARK_WOOD);
    },
    wardrobe(ctx, c) {
        shadow(ctx, 50, 9);
        box(ctx, -46, -160, 92, 160, 6, c);
        box(ctx, -46, -160, 92, 12, [6, 6, 0, 0], shade(c, -0.15));
        box(ctx, -1.5, -146, 3, 140, 0, shade(c, -0.25));
        for (const s of [-1, 1]) {
            box(ctx, s * 22 - 18, -138, 36, 120, 4, shade(c, 0.08));
            box(ctx, s * 7 - 2, -84, 4, 16, 2, "#e0b54a");
        }
    },
    dresser(ctx, c) {
        shadow(ctx, 50, 9);
        box(ctx, -46, -76, 92, 72, 6, c);
        for (let i = 0; i < 3; i++) {
            box(ctx, -40, -70 + i * 22, 80, 18, 3, shade(c, 0.08));
            box(ctx, -8, -63 + i * 22, 16, 4, 2, "#e0b54a");
        }
        legs(ctx, [-40, 40], -4, shade(c, -0.3), 6);
        oval(ctx, -26, -84, 9, 8, "#ff9ec2");
        box(ctx, 14, -98, 22, 22, 3, "#ffffff");
        box(ctx, 17, -95, 16, 16, 2, "#8fd0ff");
    },
    sideTable(ctx, c) {
        shadow(ctx, 24, 6);
        legs(ctx, [-16, 16], -40, shade(c, -0.3), 5);
        box(ctx, -24, -50, 48, 12, 5, c);
        box(ctx, -18, -30, 36, 4, 2, shade(c, -0.2));
        box(ctx, -6, -72, 12, 22, [6, 6, 2, 2], "#ffd98a");
        box(ctx, -10, -56, 20, 6, 3, "#5a5868");
    },
    chair(ctx, c) {
        shadow(ctx, 26, 6);
        legs(ctx, [-18, 18], -34, shade(c, -0.3), 5);
        box(ctx, -22, -40, 44, 9, 4, c);
        for (const s of [-1, 1]) box(ctx, s * 18 - 3, -96, 6, 60, 3, shade(c, -0.15));
        for (let i = 0; i < 3; i++) box(ctx, -18, -92 + i * 14, 36, 6, 3, c);
    },
    stool(ctx, c) {
        shadow(ctx, 22, 5);
        legs(ctx, [-12, 12], -30, "#5a5868", 4);
        box(ctx, -14, -20, 28, 3, 1, "#5a5868");
        oval(ctx, 0, -34, 20, 7, shade(c, -0.15));
        oval(ctx, 0, -37, 20, 7, c);
    },
    bench(ctx, c) {
        shadow(ctx, 60, 9);
        legs(ctx, [-50, 50], -28, shade(c, -0.35), 7);
        box(ctx, -60, -34, 120, 10, 4, c);
        box(ctx, -60, -26, 120, 4, 2, shade(c, -0.2));
    },
    catTree(ctx, c) {
        shadow(ctx, 36, 8);
        box(ctx, -34, -12, 68, 12, 4, c);
        box(ctx, -6, -150, 12, 140, 3, "#d9c3a0");
        for (let i = 0; i < 10; i++) line(ctx, "#bfa47c", 1.5, () => {
            ctx.moveTo(-6, -20 - i * 12);
            ctx.lineTo(6, -24 - i * 12);
        });
        box(ctx, -30, -86, 40, 10, 4, c);
        box(ctx, -16, -158, 48, 12, 5, c);
        oval(ctx, 18, -80, 14, 10, shade(c, -0.1));
        oval(ctx, 18, -82, 9, 5, shade(c, -0.3));
        oval(ctx, -8, -94, 4, 4, "#ffd23d");
        line(ctx, "#ffd23d", 1.5, () => {
            ctx.moveTo(-8, -90);
            ctx.lineTo(-8, -78);
        });
    },
    petBed(ctx, c) {
        oval(ctx, 0, -2, 40, 12, "rgb(0 0 0 / 0.18)");
        oval(ctx, 0, -10, 38, 14, c);
        oval(ctx, 0, -12, 28, 9, shade(c, 0.35));
        oval(ctx, -6, -14, 9, 4, "#ffffff");
    },
    piano(ctx, c) {
        shadow(ctx, 62, 11);
        box(ctx, -60, -120, 120, 120, 6, c);
        box(ctx, -60, -120, 120, 10, [6, 6, 0, 0], shade(c, -0.25));
        box(ctx, -66, -66, 132, 16, 3, shade(c, -0.15));
        box(ctx, -62, -64, 124, 10, 2, "#ffffff");
        for (let i = 0; i < 16; i++) if (i % 7 !== 2 && i % 7 !== 6) box(ctx, -58 + i * 7.6, -64, 4, 6, 1, "#1d1b26");
        box(ctx, -30, -108, 60, 26, 3, "#fffdf2");
        line(ctx, "#5a5868", 1, () => {
            for (let i = 0; i < 4; i++) {
                ctx.moveTo(-24, -102 + i * 5);
                ctx.lineTo(24, -102 + i * 5);
            }
        });
    },
    easel(ctx, c) {
        shadow(ctx, 30, 6);
        line(ctx, WOOD, 5, () => {
            ctx.moveTo(-24, 0);
            ctx.lineTo(0, -140);
            ctx.lineTo(24, 0);
            ctx.moveTo(0, -140);
            ctx.lineTo(0, -4);
        });
        box(ctx, -34, -128, 68, 62, 3, "#fffdf2");
        oval(ctx, -10, -102, 16, 12, c);
        oval(ctx, 12, -88, 12, 10, shade(c, 0.3));
        oval(ctx, -2, -112, 6, 6, "#ffd23d");
        box(ctx, -38, -66, 76, 6, 2, WOOD);
    },
    recordPlayer(ctx, c, time) {
        shadow(ctx, 40, 8);
        legs(ctx, [-30, 30], -40, DARK_WOOD, 5);
        box(ctx, -38, -48, 76, 12, 4, WOOD);
        box(ctx, -36, -64, 72, 18, 5, c);
        oval(ctx, -6, -66, 26, 6, "#1d1b26");
        oval(ctx, -6, -66, 8, 2, shade(c, 0.3));
        line(ctx, "#c3c9d6", 2.4, () => {
            ctx.moveTo(26, -70);
            ctx.lineTo(10, -66);
        });
        const n = (time * 0.6) % 1;
        ctx.globalAlpha = 1 - n;
        ctx.fillStyle = shade(c, -0.2);
        ctx.font = "16px sans-serif";
        ctx.fillText("♪", 10 + n * 16, -76 - n * 30);
        ctx.globalAlpha = 1;
    },
    lavaLamp(ctx, c, time) {
        shadow(ctx, 16, 5);
        glow(ctx, 0, -56, 60, c, 0.3);
        box(ctx, -12, -14, 24, 14, [2, 2, 6, 6], "#3a3848");
        ctx.fillStyle = shade(c, 0.55);
        ctx.beginPath();
        ctx.moveTo(-10, -14);
        ctx.lineTo(-6, -90);
        ctx.lineTo(6, -90);
        ctx.lineTo(10, -14);
        ctx.fill();
        for (let i = 0; i < 3; i++) oval(ctx, Math.sin(time + i * 2) * 2, -22 - ((time * 12 + i * 22) % 64), 4 + i % 2, 5 + i % 2 * 2, c);
        box(ctx, -7, -98, 14, 10, [5, 5, 1, 1], "#3a3848");
    },
    cushion(ctx, c) {
        oval(ctx, 0, -1, 34, 10, "rgb(0 0 0 / 0.18)");
        oval(ctx, 0, -10, 32, 13, shade(c, -0.1));
        oval(ctx, 0, -13, 28, 10, c);
        oval(ctx, 0, -13, 3, 2, shade(c, -0.25));
    },
    xmasTree(ctx, c, time) {
        shadow(ctx, 42, 9);
        box(ctx, -14, -18, 28, 18, 3, "#b8433a");
        for (let i = 0; i < 3; i++) {
            ctx.fillStyle = shade("#2c9a63", -0.1 + i * 0.05);
            ctx.beginPath();
            ctx.moveTo(0, -130 + i * 4);
            ctx.lineTo(30 + (2 - i) * 9, -18 - i * 34);
            ctx.lineTo(-30 - (2 - i) * 9, -18 - i * 34);
            ctx.fill();
        }
        for (let i = 0; i < 12; i++) {
            const t = i / 12;
            ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(time * 1.6 + i * 1.9));
            oval(ctx, Math.sin(i * 2.4) * 36 * (1 - t) * 0.85, -26 - t * 92, 3.4, 3.4, i % 2 ? c : "#ffd23d");
        }
        ctx.globalAlpha = 1;
        star(ctx, 0, -132, 10, "#ffd23d");
    },
    gamePoster(ctx, c) {
        box(ctx, -32, -44, 64, 88, 4, "#fffdfa");
        box(ctx, -27, -39, 54, 78, 2, "#1f1c3a");
        box(ctx, -16, -12, 32, 18, 9, c);
        for (const s of [-1, 1]) oval(ctx, s * 9, -3, 3, 3, "#ffffff");
        box(ctx, -12, -5, 6, 2, 1, "#ffffff");
        star(ctx, 0, -26, 7, "#ffd23d");
        box(ctx, -18, 18, 36, 4, 2, c);
    },
    pennant(ctx, c) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-40, -16);
        ctx.lineTo(48, 0);
        ctx.lineTo(-40, 16);
        ctx.closePath();
        ctx.fill();
        box(ctx, -44, -20, 8, 40, 2, "#fffdfa");
        star(ctx, -12, 0, 8, "#ffffff");
    },
    hoop(ctx, c) {
        box(ctx, -36, -46, 72, 52, 4, "#fffdfa");
        line(ctx, c, 3, () => ctx.strokeRect(-16, -30, 32, 24));
        line(ctx, "#ff7a3d", 4, () => ctx.ellipse(0, 10, 18, 5, 0, 0, Math.PI * 2));
        line(ctx, "rgb(255 255 255 / 0.85)", 1.5, () => {
            for (let i = 0; i < 5; i++) {
                ctx.moveTo(-16 + i * 8, 12);
                ctx.lineTo(-10 + i * 5, 34);
            }
        });
    },
    wallTv(ctx, c, time) {
        box(ctx, -62, -40, 124, 74, 6, "#17151f");
        const g = ctx.createLinearGradient(-56, -34, 56, 28);
        g.addColorStop(0, `hsl(${(time * 25) % 360} 70% 55%)`);
        g.addColorStop(1, shade(c, -0.2));
        box(ctx, -57, -35, 114, 64, 3, g);
        line(ctx, "rgb(255 255 255 / 0.25)", 6, () => {
            ctx.moveTo(-40, 20);
            ctx.lineTo(-10, -20);
        });
    },
    butterflies(ctx, c, time) {
        for (const [x, y, k] of [[-30, -10, 1], [16, -26, 0.8], [26, 18, 0.9]] as const) {
            const f = 0.7 + Math.abs(Math.sin(time * 3 + x)) * 0.3;
            for (const s of [-1, 1]) {
                oval(ctx, x + s * 9 * k * f, y - 4 * k, 9 * k * f, 7 * k, c, s * 0.4);
                oval(ctx, x + s * 7 * k * f, y + 6 * k, 6 * k * f, 5 * k, shade(c, 0.3), -s * 0.4);
            }
            box(ctx, x - 1.5, y - 10 * k, 3, 20 * k, 1.5, "#3a3848");
        }
    },
    bow(ctx, c) {
        for (const s of [-1, 1]) {
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(s * 40, -40, s * 46, 0);
            ctx.quadraticCurveTo(s * 40, 34, 0, 0);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(s * 4, 4);
            ctx.lineTo(s * 22, 44);
            ctx.lineTo(s * 12, 46);
            ctx.closePath();
            ctx.fill();
        }
        oval(ctx, 0, 0, 9, 10, shade(c, -0.15));
    },
    wreath(ctx, c) {
        line(ctx, "#4c9a4f", 9, () => ctx.ellipse(0, 0, 32, 32, 0, 0, Math.PI * 2));
        for (let i = 0; i < 10; i++) {
            const a = i / 10 * Math.PI * 2;
            for (let k = 0; k < 5; k++) oval(ctx, Math.cos(a) * 32 + Math.cos(k * 1.26) * 4, Math.sin(a) * 32 + Math.sin(k * 1.26) * 4, 3.6, 3.6, i % 2 ? c : "#ffffff");
        }
    },
    photos(ctx, c) {
        for (const [x, y, w, h, r] of [[-40, -20, 34, 40, -0.08], [0, -30, 40, 32, 0.05], [30, 8, 30, 36, -0.04]] as const) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(r);
            box(ctx, -w / 2, -h / 2, w, h, 2, "#fffdfa");
            box(ctx, -w / 2 + 4, -h / 2 + 4, w - 8, h - 12, 1, x < 0 ? c : x > 20 ? "#8fd0ff" : "#ffd98a");
            ctx.restore();
        }
    },
    moonLamp(ctx, c) {
        glow(ctx, 0, 0, 70, "#fff3c4", 0.35);
        oval(ctx, 0, 0, 30, 30, "#fff3c4");
        oval(ctx, 6, 4, 24, 24, shade("#fff3c4", -0.04));
        for (const [x, y, r] of [[-10, -8, 6], [8, 10, 4.5], [12, -12, 3.5], [-12, 12, 3]] as const) oval(ctx, x, y, r, r, "#efdca0");
        box(ctx, -6, 30, 12, 4, 2, c);
    },
    plantShelf(ctx, c, time) {
        box(ctx, -56, 0, 112, 10, 4, c);
        for (const x of [-34, 0, 34]) {
            box(ctx, x - 11, -20, 22, 20, [3, 3, 7, 7], "#e0875a");
            for (let i = 0; i < 5; i++) oval(ctx, x + (i - 2) * 5 + Math.sin(time + i) * 0.6, -24 - (i % 2) * 6, 5, 10, i % 2 ? "#4fb062" : "#62c06e", (i - 2) * 0.35);
        }
        for (let i = 0; i < 4; i++) oval(ctx, 34 + Math.sin(i) * 4, 14 + i * 8, 4, 6, "#62c06e");
    },
    corkboard(ctx, c) {
        box(ctx, -46, -34, 92, 68, 4, WOOD);
        box(ctx, -41, -29, 82, 58, 2, "#d9b380");
        for (const [x, y, w, h, col] of [[-34, -22, 26, 22, "#fffdfa"], [-2, -24, 30, 18, "#ffd98a"], [-24, 6, 30, 18, "#8fd0ff"], [12, 0, 22, 24, "#fffdfa"]] as const) {
            box(ctx, x, y, w, h, 1, col);
            oval(ctx, x + w / 2, y + 2, 2.6, 2.6, c);
        }
    },
    starDecals(ctx, c, time) {
        for (let i = 0; i < 9; i++) {
            const x = Math.cos(i * 2.4) * (12 + i * 5), y = Math.sin(i * 2.4) * (10 + i * 4);
            ctx.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(time * 1.4 + i));
            star(ctx, x, y, 4 + i % 3 * 2, i % 3 ? "#fff3c4" : shade(c, 0.4));
        }
        ctx.globalAlpha = 1;
    },
    checkRug(ctx, c) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-100, -26);
        ctx.lineTo(100, -26);
        ctx.lineTo(124, 26);
        ctx.lineTo(-124, 26);
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-130, -30, 260, 60);
        for (let r = 0; r < 4; r++) for (let k = 0; k < 10; k++) if ((r + k) % 2) {
            const y = -26 + r * 13, w = 200 + r * 13;
            box(ctx, -w / 2 + k * w / 10, y, w / 10 + 1, 13, 0, c);
        }
        ctx.restore();
    },
    fluffyRug(ctx, c) {
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2;
            oval(ctx, Math.cos(a) * 92, Math.sin(a) * 26, 20, 10, shade(c, 0.1));
        }
        oval(ctx, 0, 0, 96, 28, c);
        oval(ctx, -20, -6, 40, 9, shade(c, 0.25));
    },
    gamerMat(ctx, c) {
        ctx.fillStyle = "#1f1c2e";
        ctx.beginPath();
        ctx.moveTo(-90, -24);
        ctx.lineTo(90, -24);
        ctx.lineTo(110, 24);
        ctx.lineTo(-110, 24);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = c;
        ctx.lineWidth = 4;
        ctx.stroke();
        line(ctx, shade(c, 0.3), 3, () => {
            ctx.moveTo(-40, 8);
            ctx.lineTo(-20, -10);
            ctx.lineTo(0, 8);
            ctx.lineTo(20, -10);
            ctx.lineTo(40, 8);
        });
    },
    lanterns(ctx, c, time) {
        line(ctx, "rgb(40 36 52 / 0.6)", 2, () => {
            ctx.moveTo(-150, -6);
            ctx.quadraticCurveTo(0, 30, 150, -6);
        });
        for (let i = 0; i < 6; i++) {
            const x = -125 + i * 50, y = 10 + Math.sin(i / 5 * Math.PI) * 10, sway = Math.sin(time + i) * 2;
            const color = i % 2 ? c : ["#ffd98a", "#ff9ec2", "#8fd0ff"][i % 3];
            glow(ctx, x + sway, y + 16, 26, color, 0.35);
            oval(ctx, x + sway, y + 16, 14, 13, color);
            box(ctx, x + sway - 6, y, 12, 4, 1, "#3a3848");
            line(ctx, "rgb(0 0 0 / 0.12)", 1.5, () => {
                ctx.moveTo(x + sway - 14, y + 16);
                ctx.lineTo(x + sway + 14, y + 16);
            });
        }
    },
    fan(ctx, c, time) {
        line(ctx, "#3a3648", 3, () => {
            ctx.moveTo(0, -60);
            ctx.lineTo(0, -10);
        });
        ctx.save();
        ctx.translate(0, -6);
        ctx.scale(1, 0.3);
        for (let i = 0; i < 4; i++) {
            ctx.save();
            ctx.rotate(time * 4 + i * Math.PI / 2);
            box(ctx, 6, -9, 70, 18, 9, c);
            ctx.restore();
        }
        ctx.restore();
        oval(ctx, 0, -4, 14, 8, "#3a3648");
        glow(ctx, 0, 6, 26, "#ffe7a8", 0.4);
        oval(ctx, 0, 6, 8, 6, "#fff3c4");
    },
    chandelier(ctx, c, time) {
        line(ctx, "#c9a24a", 2, () => {
            ctx.moveTo(0, -60);
            ctx.lineTo(0, -16);
        });
        glow(ctx, 0, 10, 90, "#ffe7a8", 0.3);
        line(ctx, "#e0b54a", 4, () => ctx.ellipse(0, 2, 46, 12, 0, 0, Math.PI));
        for (let i = 0; i < 5; i++) {
            const x = -40 + i * 20, y = 6 + Math.sin(i / 4 * Math.PI) * 8;
            box(ctx, x - 3, y - 10, 6, 10, 1, "#fff3c4");
            oval(ctx, x, y - 14, 2.6, 4.5, "#ffb02e");
            ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(time * 2 + i));
            oval(ctx, x, y + 10, 3, 6, shade(c, 0.5));
            ctx.globalAlpha = 1;
        }
    }
};

/** Where a click finds them, in their own coordinates: left, top, width, height */
export const NEW_SIZES: Record<string, [number, number, number, number]> = {
    gamingChair: [-34, -116, 68, 122], gamingPc: [-66, -126, 132, 132], dumbbells: [-42, -48, 84, 54], punchingBag: [-30, -180, 60, 186], drums: [-86, -104, 172, 110],
    miniFridge: [-30, -88, 60, 94], canopyBed: [-94, -196, 188, 202], vanity: [-50, -146, 100, 152], teddy: [-30, -80, 60, 86], heartChair: [-44, -108, 88, 114],
    vase: [-38, -84, 76, 90], floorMirror: [-30, -154, 60, 160], candles: [-26, -70, 52, 76], singleBed: [-66, -74, 132, 82], wardrobe: [-50, -164, 100, 170],
    dresser: [-50, -100, 100, 106], sideTable: [-28, -76, 56, 82], chair: [-26, -100, 52, 106], stool: [-24, -46, 48, 52], bench: [-64, -38, 128, 44],
    catTree: [-38, -162, 76, 168], petBed: [-42, -26, 84, 30], piano: [-68, -124, 136, 130], easel: [-38, -144, 76, 150], recordPlayer: [-40, -96, 80, 102],
    lavaLamp: [-16, -102, 32, 108], cushion: [-34, -24, 68, 28], xmasTree: [-46, -144, 92, 150],
    gamePoster: [-34, -46, 68, 92], pennant: [-46, -22, 96, 44], hoop: [-38, -48, 76, 86], wallTv: [-64, -42, 128, 78], butterflies: [-46, -40, 88, 72],
    bow: [-48, -32, 96, 80], wreath: [-40, -40, 80, 80], photos: [-60, -50, 112, 94], moonLamp: [-34, -34, 68, 68], plantShelf: [-58, -40, 116, 80],
    corkboard: [-48, -36, 96, 72], starDecals: [-56, -46, 112, 92], checkRug: [-126, -28, 252, 56], fluffyRug: [-114, -36, 228, 72], gamerMat: [-112, -26, 224, 52],
    lanterns: [-154, -10, 308, 56], fan: [-80, -62, 160, 84], chandelier: [-50, -62, 100, 90]
};
