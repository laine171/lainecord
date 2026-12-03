/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { heart, star } from "./avatar/drawAvatar";
import type { Layout } from "./world";

export type LobbyEvent = "christmas" | "newYear" | "valentine" | "stPatrick" | "easter" | "july4" | "halloween" | "thanksgiving";

/** The fourth Thursday of November */
export function getThanksgiving(year: number) {
    const first = new Date(year, 10, 1).getDay();
    return 1 + (4 - first + 7) % 7 + 21;
}

export function getEvent(date: Date): LobbyEvent | null {
    const m = date.getMonth() + 1, d = date.getDate();
    if (m === 12 && d <= 28) return "christmas";
    if ((m === 12 && d >= 30) || (m === 1 && d <= 2)) return "newYear";
    if (m === 2 && d >= 12 && d <= 15) return "valentine";
    if (m === 3 && d >= 15 && d <= 18) return "stPatrick";
    if ((m === 3 && d >= 25) || (m === 4 && d <= 21)) return "easter";
    if (m === 7 && d >= 3 && d <= 5) return "july4";
    if (m === 10 && d >= 15) return "halloween";
    if (m === 11 && Math.abs(d - getThanksgiving(date.getFullYear())) <= 2) return "thanksgiving";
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

function bats(ctx: Ctx, width: number, time: number) {
    for (let i = 0; i < 6; i++) {
        const t = (time * 0.05 + i / 6) % 1, x = width * t, y = 60 + i % 3 * 50 + Math.sin(time * 1.5 + i) * 26, flap = Math.sin(time * 14 + i) * 7;
        ctx.fillStyle = "#2b2140";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - 12, y - 10 - flap, x - 22, y - 2 + flap * 0.4);
        ctx.quadraticCurveTo(x - 12, y + 2, x, y + 6);
        ctx.quadraticCurveTo(x + 12, y + 2, x + 22, y - 2 + flap * 0.4);
        ctx.quadraticCurveTo(x + 12, y - 10 - flap, x, y);
        ctx.fill();
        oval(ctx, x, y + 1, 4.5, 5.5, "#2b2140");
    }
}

function clover(ctx: Ctx, x: number, y: number, size: number) {
    ctx.strokeStyle = "#2f8a3f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2, y - size * 1.3);
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 + (k - 1) * 2.1;
        oval(ctx, x + 2 + Math.cos(a) * size * 0.55, y - size * 1.5 + Math.sin(a) * size * 0.55, size * 0.5, size * 0.5, "#3fbf55");
    }
}

function rainbow(ctx: Ctx, x: number, y: number, size: number) {
    ["#ff5a5f", "#ffa52e", "#ffd23d", "#34c779", "#3a9bff", "#a05bff"].forEach((color, i) => {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(x, y, size - i * 9, Math.PI, 0);
        ctx.stroke();
    });
    ctx.globalAlpha = 1;
}

function harvestTable(ctx: Ctx, x: number, y: number) {
    oval(ctx, x, y + 2, 78, 14, "rgb(0 0 0 / 0.18)");
    ctx.fillStyle = "#8a5a35";
    for (const dx of [-56, 52]) ctx.fillRect(x + dx, y - 30, 7, 30);
    ctx.fillStyle = "#a96b3e";
    ctx.beginPath();
    ctx.roundRect(x - 68, y - 40, 136, 14, 5);
    ctx.fill();
    ctx.fillStyle = "#e9e2d4";
    ctx.beginPath();
    ctx.roundRect(x - 70, y - 44, 140, 8, 4);
    ctx.fill();
    // A pie, corn and apples
    oval(ctx, x - 34, y - 48, 20, 7, "#d9893a");
    oval(ctx, x - 34, y - 51, 16, 5, "#f2b45a");
    for (const dx of [6, 18]) {
        ctx.fillStyle = "#f2c94c";
        ctx.beginPath();
        ctx.ellipse(x + dx, y - 56, 4.5, 12, 0.3, 0, 7);
        ctx.fill();
    }
    for (const [dx, c] of [[40, "#e5383b"], [50, "#f2a83a"], [45, "#c9472f"]] as const) oval(ctx, x + dx, y - 50 - (dx === 45 ? 7 : 0), 6, 6, c);
}

/** Things that stand around, with how far in front they are */
export function getEventThings(ctx: Ctx, layout: Layout, event: LobbyEvent | null, time: number): [y: number, paint: () => void][] {
    const { width: W } = layout;
    switch (event) {
        case "christmas":
            return [[190, () => christmasTree(ctx, W * 0.5, 190, time)]];
        case "halloween":
            return [
                ...([[0.46, 200, 22], [0.54, 212, 28], [0.06, 520, 26], [0.94, 520, 30], [0.5, 182, 16]] as const).map(([x, y, s]): [number, () => void] => [y, () => pumpkin(ctx, W * x, y, s, time)]),
                [-1, () => bats(ctx, W, time)]
            ];
        case "thanksgiving":
            return [
                [196, () => harvestTable(ctx, W * 0.5, 196)],
                ...([[0.08, 525, 20], [0.93, 530, 24]] as const).map(([x, y, s]): [number, () => void] => [y, () => pumpkin(ctx, W * x, y, s, 0)])
            ];
        case "stPatrick":
            return [
                [-1, () => rainbow(ctx, W * 0.5, 120, 120)],
                ...Array.from({ length: 10 }, (_, i): [number, () => void] => {
                    const x = W * (0.06 + i * 0.098), y = 176 + (i * 151) % 380;
                    return [y, () => clover(ctx, x, y, 9 + i % 3 * 2)];
                })
            ];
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
        case "newYear": case "july4":
            return [[-1, () => {
                for (let b = 0; b < 3; b++) {
                    const t = (time * 0.4 + b / 3) % 1, x = W * (0.25 + b * 0.25) + Math.sin(Math.floor(time * 0.4 + b / 3) * 7 + b) * 90;
                    for (let i = 0; i < 18; i++) {
                        const a = i / 18 * Math.PI * 2, r = t * 62;
                        ctx.globalAlpha = (1 - t) * 0.9;
                        oval(ctx, x + Math.cos(a) * r, 34 + Math.sin(a) * r * 0.6 + t * t * 18, 3, 3, (event === "july4" ? ["#ff3b4e", "#ffffff", "#3a7bff"] : ["#ff5c8f", "#ffd23d", "#5ee0ff"])[b]);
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
