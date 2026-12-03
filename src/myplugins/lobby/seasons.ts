/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { hash } from "./hash";
import type { Layout, Spot } from "./world";

/*
 * How the world looks in each part of the year. Everything is drawn from the date, so it changes by itself.
 */

export type Season = "winter" | "spring" | "summer" | "autumn";

type Ctx = CanvasRenderingContext2D;

export function getSeason(date: Date): Season {
    const m = date.getMonth();
    return m === 11 || m < 2 ? "winter" : m < 5 ? "spring" : m < 8 ? "summer" : "autumn";
}

export const mixColor = (a: string, b: string, amount: number) => {
    const p = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
    return "#" + [1, 3, 5].map(i => Math.round(p(a, i) * (1 - amount) + p(b, i) * amount).toString(16).padStart(2, "0")).join("");
};

/** What the season does to the ground, the grass and the water */
const TINTS: Record<Season, { light: [string, number, string, number, string, number]; dark: [string, number, string, number, string, number]; }> = {
    // ground color and amount, grass color and amount, water color and amount
    winter: { light: ["#f6f9ff", 0.84, "#ffffff", 0.85, "#e8f4ff", 0.7], dark: ["#cdd8ea", 0.26, "#e2eaf6", 0.34, "#a9c8e8", 0.34] },
    spring: { light: ["#eefae6", 0.3, "#a6e397", 0.35, "#bfe9ff", 0.2], dark: ["#2c5a3a", 0.08, "#4fb062", 0.16, "#3a7fc0", 0.12] },
    summer: { light: ["#fbf6d6", 0.28, "#8bd476", 0.4, "#8fd8ff", 0.3], dark: ["#3a5a2a", 0.08, "#3fa350", 0.2, "#2f86d8", 0.18] },
    autumn: { light: ["#f8dfbd", 0.36, "#e8b46a", 0.4, "#c2dcef", 0.15], dark: ["#7a4a22", 0.16, "#a2622a", 0.34, "#4a6a90", 0.1] }
};

export function tintColors<C extends { ground: string; park: string; water: string; }>(c: C, season: Season | null, light: boolean): C {
    if (!season) return c;
    const [g, ga, p, pa, w, wa] = TINTS[season][light ? "light" : "dark"];
    return { ...c, ground: mixColor(c.ground, g, ga), park: mixColor(c.park, p, pa), water: mixColor(c.water, w, wa) };
}

export function getLeaf(base: string, season: Season | null) {
    switch (season) {
        case "autumn": return mixColor(base, "#e08a3c", 0.7);
        case "spring": return mixColor(base, "#ffa8cc", 0.82);
        case "winter": return mixColor(base, "#ffffff", 0.3);
        case "summer": return mixColor(base, "#3fbf55", 0.3);
        default: return base;
    }
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, rotation = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    ctx.fill();
}

/** Snow on top of a round tree */
export function snowCap(ctx: Ctx, x: number, y: number, size: number) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(x, y - size * 1.02, size * 0.26, size * 0.12, 0, Math.PI, 0);
    ctx.ellipse(x + size * 0.12, y - size * 0.98, size * 0.22, size * 0.1, 0, Math.PI, 0);
    ctx.fill();
}

/** Away from the places people go to, and from the paths */
function isFree(layout: Layout, x: number, y: number) {
    const spots: [Spot, number, number][] = [[layout.arcade, 190, 110], [layout.stage, 190, 110], [layout.nap, 200, 100], [layout.cabin, 200, 110], ...layout.fires.map((f): [Spot, number, number] => [f, 160, 90])];
    if (y < 150 || y > 565) return false;
    return spots.every(([s, rx, ry]) => ((x - s.x) / rx) ** 2 + ((y - s.y + 20) / ry) ** 2 > 1);
}

/** The same spots every time for the same kind of thing */
function getSpots(layout: Layout, kind: string, count: number) {
    const spots: Spot[] = [];
    for (let i = 0; spots.length < count && i < count * 12; i++) {
        const x = 30 + hash(`${kind}x${i}`) * (layout.width - 60), y = 150 + hash(`${kind}y${i}`) * 420;
        if (isFree(layout, x, y) && spots.every(s => Math.hypot(s.x - x, (s.y - y) * 1.6) > 90)) spots.push({ x, y });
    }
    return spots;
}

function snowman(ctx: Ctx, x: number, y: number, time: number) {
    oval(ctx, x, y + 2, 34, 9, "rgb(0 0 0 / 0.16)");
    oval(ctx, x, y - 22, 28, 24, "#ffffff");
    oval(ctx, x, y - 60, 21, 19, "#f7fbff");
    oval(ctx, x, y - 92, 15, 14, "#ffffff");
    ctx.fillStyle = "#e5383b";
    ctx.beginPath();
    ctx.roundRect(x - 18, y - 80, 36, 8, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + 6, y - 78, 8, 22 + Math.sin(time * 2) * 2, 3);
    ctx.fill();
    for (const s of [-1, 1]) oval(ctx, x + s * 5, y - 96, 2, 2, "#1d1b26");
    ctx.fillStyle = "#ff8a2b";
    ctx.beginPath();
    ctx.moveTo(x, y - 92);
    ctx.lineTo(x + 14, y - 89);
    ctx.lineTo(x, y - 87);
    ctx.fill();
    for (const dy of [-64, -54, -30]) oval(ctx, x, y + dy, 2.4, 2.4, "#1d1b26");
    ctx.strokeStyle = "#6b4a35";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * 18, y - 62);
        ctx.lineTo(x + s * 42, y - 78 + Math.sin(time * 1.5 + s) * 3);
        ctx.stroke();
    }
    ctx.fillStyle = "#2b2838";
    ctx.fillRect(x - 13, y - 118, 26, 16);
    ctx.fillRect(x - 19, y - 104, 38, 4);
}

function umbrella(ctx: Ctx, x: number, y: number) {
    oval(ctx, x + 10, y + 2, 44, 10, "rgb(0 0 0 / 0.14)");
    ctx.fillStyle = "#ff8fab";
    ctx.beginPath();
    ctx.roundRect(x - 34, y - 12, 56, 20, 6);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 3; i++) ctx.fillRect(x - 28 + i * 18, y - 12, 7, 20);
    ctx.strokeStyle = "#8a6448";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 30, y + 2);
    ctx.lineTo(x + 26, y - 70);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? "#ffffff" : "#ff5a5f";
        ctx.beginPath();
        ctx.moveTo(x + 26, y - 82);
        ctx.arc(x + 26, y - 66, 46, Math.PI + i * Math.PI / 5, Math.PI + (i + 1) * Math.PI / 5);
        ctx.fill();
    }
}

/** Little things on the ground. They are drawn under everyone */
export function drawSeasonGround(ctx: Ctx, layout: Layout, season: Season | null, light: boolean) {
    switch (season) {
        case "winter":
            for (const { x, y } of getSpots(layout, "drift", 14)) {
                oval(ctx, x + 3, y + 3, 46, 12, light ? "rgb(150 170 200 / 0.25)" : "rgb(0 0 0 / 0.18)");
                oval(ctx, x, y, 44, 12, light ? "#ffffff" : "#e8eef8");
                oval(ctx, x - 14, y - 5, 20, 8, light ? "#ffffff" : "#f2f6fc");
            }
            break;
        case "autumn":
            for (const [n, { x, y }] of getSpots(layout, "leaves", 12).entries()) for (let i = 0; i < 9; i++) {
                const a = hash(`l${n} ${i}`) * 6.28, r = hash(`r${n} ${i}`) * 26;
                oval(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.45, 6, 3.2, ["#e0702c", "#f2a83a", "#c9472f", "#d98a2b"][i % 4], a);
            }
            break;
        case "spring":
            for (const [n, { x, y }] of getSpots(layout, "flowers", 18).entries()) for (let i = 0; i < 4; i++) {
                const fx = x + (i - 1.5) * 13, fy = y + (i % 2) * 6, color = ["#ff9ec2", "#ffd23d", "#c9a8ff", "#ffffff"][(n + i) % 4];
                ctx.strokeStyle = "#4f9a55";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(fx, fy);
                ctx.lineTo(fx, fy - 9);
                ctx.stroke();
                for (let k = 0; k < 5; k++) oval(ctx, fx + Math.cos(k * 1.257) * 3.2, fy - 11 + Math.sin(k * 1.257) * 3.2, 2.6, 2.6, color);
                oval(ctx, fx, fy - 11, 1.8, 1.8, "#ffb02e");
            }
            break;
        case "summer":
            for (const [n, { x, y }] of getSpots(layout, "sun", 10).entries()) for (let i = 0; i < 3; i++) {
                const fx = x + (i - 1) * 16, fy = y + (i % 2) * 5, tall = 20 + (n + i) % 3 * 5;
                ctx.strokeStyle = "#4f9a55";
                ctx.lineWidth = 2.4;
                ctx.beginPath();
                ctx.moveTo(fx, fy);
                ctx.lineTo(fx, fy - tall);
                ctx.stroke();
                for (let k = 0; k < 8; k++) oval(ctx, fx + Math.cos(k * 0.785) * 5, fy - tall + Math.sin(k * 0.785) * 5, 3.4, 2, "#ffc93d", k * 0.785);
                oval(ctx, fx, fy - tall, 3.4, 3.4, "#8a5a2b");
            }
            break;
    }
}

/** Bigger things that stand in the world, sorted with everyone else */
export function getSeasonThings(ctx: Ctx, layout: Layout, season: Season | null, time: number): [y: number, paint: () => void][] {
    const W = layout.width;
    if (season === "winter") return [[560, () => snowman(ctx, W * 0.31, 560, time)]];
    if (season === "summer") return [[138, () => umbrella(ctx, W * 0.22, 138)]];
    return [];
}

/** Falling snow, petals and leaves, or fireflies on summer nights. On the screen, not in the world */
export function drawSeasonSky(ctx: Ctx, season: Season | null, time: number, width: number, height: number, light: boolean, day: number) {
    if (!season) return;
    if (season === "summer") {
        // Fireflies at night, little sparkles during the day
        for (let i = 0; i < 18; i++) {
            const x = (hash(`f${i}`) * width + Math.sin(time * 0.4 + i) * 40 + width) % width;
            const y = height * 0.25 + hash(`g${i}`) * height * 0.7 + Math.cos(time * 0.5 + i * 2) * 18;
            const on = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7);
            ctx.globalAlpha = (1 - day) * 0.85 * on + day * 0.25 * on;
            const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
            g.addColorStop(0, day > 0.5 ? "#fff6b0" : "#e8ff8a");
            g.addColorStop(1, "rgb(232 255 138 / 0)");
            ctx.fillStyle = g;
            ctx.fillRect(x - 9, y - 9, 18, 18);
        }
        ctx.globalAlpha = 1;
        return;
    }
    const count = season === "winter" ? 70 : 26;
    for (let i = 0; i < count; i++) {
        const speed = season === "winter" ? 22 + i % 5 * 7 : 30 + i % 5 * 6;
        const x = ((i * 137.5 + Math.sin(time * 0.6 + i) * 30 + time * 10) % (width + 20)) - 10;
        const y = ((i * 89.3 + time * speed) % (height + 20)) - 10;
        if (season === "winter") {
            const r = 1.6 + i % 4 * 0.9;
            ctx.globalAlpha = 0.55 + i % 3 * 0.15;
            // A faint edge, so flakes still show on white
            if (light) oval(ctx, x, y, r + 0.8, r + 0.8, "rgb(120 140 180 / 0.35)");
            oval(ctx, x, y, r, r, "#ffffff");
        } else {
            ctx.globalAlpha = 0.6;
            oval(ctx, x, y, 5, 2.6, season === "spring" ? ["#ff9ec2", "#ffc4da", "#ffffff"][i % 3] : ["#e0702c", "#f2a83a", "#c9472f"][i % 3], time * 1.5 + i);
        }
    }
    ctx.globalAlpha = 1;
}
