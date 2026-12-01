/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { heart, star } from "./avatar/drawAvatar";
import type { Layout } from "./world";

export type LobbyEvent = "christmas" | "newYear" | "valentine" | "easter" | "halloween";

export function getEvent(date: Date): LobbyEvent | null {
    const m = date.getMonth() + 1, d = date.getDate();
    if (m === 12 && d <= 28) return "christmas";
    if ((m === 12 && d >= 30) || (m === 1 && d <= 2)) return "newYear";
    if (m === 2 && d >= 12 && d <= 15) return "valentine";
    if ((m === 3 && d >= 25) || (m === 4 && d <= 21)) return "easter";
    if (m === 10 && d >= 15) return "halloween";
    return null;
}

type Ctx = CanvasRenderingContext2D;

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function christmasTree(ctx: Ctx, x: number, y: number, time: number) {
    oval(ctx, x, y, 46, 12, "rgb(0 0 0 / 0.2)");
    ctx.fillStyle = "#6b4a35";
    ctx.fillRect(x - 8, y - 22, 16, 22);
    for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ["#1f7a4d", "#258a58", "#2c9a63"][i];
        ctx.beginPath();
        ctx.moveTo(x, y - 150 + i * 4 - (2 - i) * -2);
        ctx.lineTo(x + 24 + (2 - i) * 13, y - 18 - i * 38);
        ctx.lineTo(x - 24 - (2 - i) * 13, y - 18 - i * 38);
        ctx.closePath();
        ctx.fill();
    }
    for (let i = 0; i < 16; i++) {
        const t = i / 16, w = 44 * (1 - t);
        const on = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.6 + i * 1.9));
        ctx.globalAlpha = on;
        oval(ctx, x + Math.sin(i * 2.4) * w * 0.85, y - 28 - t * 104, 4.2, 4.2, ["#ff4d5e", "#ffd23d", "#4aa8ff", "#ff9ec2"][i % 4]);
    }
    ctx.globalAlpha = 1;
    star(ctx, x, y - 152, 13 + Math.sin(time * 3), "#ffd23d");
    [[-34, "#e5383b"], [0, "#2f8dff"], [32, "#30b65a"]].forEach(([dx, c], i) => {
        ctx.fillStyle = c as string;
        ctx.beginPath();
        ctx.roundRect(x + (dx as number) - 11, y - 16 + i % 2 * 5, 22, 18, 3);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + (dx as number) - 2, y - 16 + i % 2 * 5, 4, 18);
    });
}

function pumpkin(ctx: Ctx, x: number, y: number, size: number, time: number) {
    oval(ctx, x, y + 2, size * 1.1, size * 0.3, "rgb(0 0 0 / 0.2)");
    ctx.fillStyle = "#4f7a35";
    ctx.fillRect(x - 3, y - size * 1.65, 6, size * 0.4);
    for (const dx of [-0.55, 0.55, 0]) oval(ctx, x + dx * size, y - size * 0.65, size * 0.62, size * 0.7, dx ? "#e07a1f" : "#f28c2a");
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 6 + x);
    ctx.fillStyle = "#ffe27a";
    for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * size * 0.16, y - size * 0.72);
        ctx.lineTo(x + s * size * 0.5, y - size * 0.72);
        ctx.lineTo(x + s * size * 0.34, y - size);
        ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y - size * 0.48, size * 0.42, 0.15, Math.PI - 0.15);
    ctx.fill();
    ctx.globalAlpha = 1;
}

function egg(ctx: Ctx, x: number, y: number, color: string) {
    oval(ctx, x, y + 1, 11, 4, "rgb(0 0 0 / 0.16)");
    oval(ctx, x, y - 12, 10, 13, color);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.4;
    for (const dy of [-16, -9]) {
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx.lineTo(x - 8.5 + i * 2.1, y + dy + (i % 2 ? 2.4 : -1));
        ctx.stroke();
    }
}

/** Things that stand around, with how far in front they are */
export function getEventThings(ctx: Ctx, layout: Layout, event: LobbyEvent | null, time: number): [y: number, paint: () => void][] {
    const { width: W } = layout;
    switch (event) {
        case "christmas":
            return [[190, () => christmasTree(ctx, W * 0.5, 190, time)]];
        case "halloween":
            return ([[0.46, 200, 22], [0.54, 212, 28], [0.06, 520, 26], [0.94, 520, 30], [0.5, 182, 16]] as const).map(([x, y, s]): [number, () => void] => [y, () => pumpkin(ctx, W * x, y, s, time)]);
        case "easter":
            return Array.from({ length: 9 }, (_, i): [number, () => void] => {
                const x = W * (0.08 + i * 0.105), y = 172 + (i * 137) % 370;
                return [y, () => egg(ctx, x, y, ["#ff9ec2", "#8fd0ff", "#b8e986", "#ffd98a", "#c9a8ff"][i % 5])];
            });
        case "valentine":
            return Array.from({ length: 7 }, (_, i): [number, () => void] => [600 + i, () => {
                const t = (time * 0.09 + i / 7) % 1;
                ctx.globalAlpha = Math.sin(t * Math.PI) * 0.8;
                heart(ctx, W * (0.1 + i * 0.135) + Math.sin(time + i) * 22, 560 - t * 480, 13 + i % 3 * 5, i % 2 ? "#ff5c8f" : "#ff9ec2");
                ctx.globalAlpha = 1;
            }]);
        case "newYear":
            return [[-1, () => {
                for (let b = 0; b < 3; b++) {
                    const t = (time * 0.4 + b / 3) % 1, x = W * (0.25 + b * 0.25) + Math.sin(Math.floor(time * 0.4 + b / 3) * 7 + b) * 90;
                    for (let i = 0; i < 18; i++) {
                        const a = i / 18 * Math.PI * 2, r = t * 62;
                        ctx.globalAlpha = (1 - t) * 0.9;
                        oval(ctx, x + Math.cos(a) * r, 34 + Math.sin(a) * r * 0.6 + t * t * 18, 3, 3, ["#ff5c8f", "#ffd23d", "#5ee0ff"][b]);
                    }
                }
                ctx.globalAlpha = 1;
            }]];
        default:
            return [];
    }
}

/** For somebody who has a birthday */
export function drawParty(ctx: Ctx, x: number, y: number, size: number, time: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    [[-34, "#ff5c8f", 0], [36, "#4aa8ff", 1.4], [-46, "#ffd23d", 2.6]].forEach(([dx, c, p]) => {
        const bx = (dx as number) + Math.sin(time + (p as number)) * 3, by = -88 - (p as number) * 5 + Math.sin(time * 1.3 + (p as number)) * 3;
        ctx.strokeStyle = "rgb(255 255 255 / 0.7)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo((dx as number) * 0.5, -24);
        ctx.quadraticCurveTo(bx, by + 40, bx, by + 14);
        ctx.stroke();
        oval(ctx, bx, by, 11, 14, c as string);
        oval(ctx, bx - 3.5, by - 5, 2.6, 4, "rgb(255 255 255 / 0.6)");
    });
    oval(ctx, 34, 4, 18, 5, "rgb(0 0 0 / 0.18)");
    ctx.fillStyle = "#ffd9e6";
    ctx.beginPath();
    ctx.roundRect(18, -18, 32, 22, 5);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(18, -20, 32, 8, 4);
    ctx.fill();
    ctx.fillStyle = "#f0447c";
    ctx.fillRect(33, -30, 3, 11);
    oval(ctx, 34.5, -33 + Math.sin(time * 9) * 0.6, 2.4, 4, "#ffb02e");
    ctx.restore();
}
