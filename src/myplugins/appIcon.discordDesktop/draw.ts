/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

interface IconStyle {
    name: string;
    colors: [string, string];
    /** Color of the letter */
    ink: string;
}

export const ICONS: Record<string, IconStyle> = {
    classic: { name: "Classic", colors: ["#7c5cff", "#f04e96"], ink: "#fff" },
    rose: { name: "Rose", colors: ["#ff6f9f", "#c21e5b"], ink: "#fff" },
    ocean: { name: "Ocean", colors: ["#22c7e8", "#0a5cff"], ink: "#fff" },
    mint: { name: "Mint", colors: ["#4fe3c0", "#0f8f74"], ink: "#fff" },
    sunset: { name: "Sunset", colors: ["#ffb347", "#f0346f"], ink: "#fff" },
    midnight: { name: "Midnight", colors: ["#2b2b4f", "#07070f"], ink: "#c9c6ff" },
    paper: { name: "Paper", colors: ["#ffffff", "#e4e1f2"], ink: "#5b43d6" }
};

const cache = new Map<string, string>();

/** Draws the Lainecord logo: an island above a rounded L */
export function drawIcon(id: string, size: number) {
    const key = `${id}-${size}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const { colors, ink } = ICONS[id];
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(size / 256, size / 256);

    const fill = ctx.createLinearGradient(30, 10, 226, 246);
    fill.addColorStop(0, colors[0]);
    fill.addColorStop(1, colors[1]);
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 240, 66);
    ctx.fillStyle = fill;
    ctx.fill();

    const light = ctx.createLinearGradient(0, 8, 0, 160);
    light.addColorStop(0, "rgba(255, 255, 255, 0.32)");
    light.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = light;
    ctx.fill();

    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.roundRect(92, 46, 72, 24, 12);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.lineWidth = 30;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(98, 104);
    ctx.lineTo(98, 188);
    ctx.lineTo(164, 188);
    ctx.stroke();

    const url = canvas.toDataURL("image/png");
    cache.set(key, url);
    return url;
}
