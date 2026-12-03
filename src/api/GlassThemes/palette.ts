/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

interface Color {
    h: number;
    s: number;
    l: number;
}

export function rgbToHsl(r: number, g: number, b: number): Color {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (!d) return { h: 0, s: 0, l };
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)), l };
}

export function hslToHex({ h, s, l }: Color) {
    const f = (n: number) => {
        const k = (n + h / 30) % 12;
        const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0");
    };
    return `#${f(0)}${f(8)}${f(4)}`;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** Turns the pixels of a small picture into accent, three glows, dark and light base */
export function makePalette(data: Uint8ClampedArray) {
    // 24 hues, each counted by how colorful its pixels are
    const buckets = Array.from({ length: 24 }, () => ({ weight: 0, x: 0, y: 0, s: 0, l: 0 }));
    let grey = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const { h, s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        const chroma = s * (1 - Math.abs(2 * l - 1));
        if (chroma < 0.08) {
            grey++;
            continue;
        }
        const bucket = buckets[Math.floor(h / 15) % 24];
        const angle = h * Math.PI / 180;
        bucket.weight += chroma;
        bucket.x += Math.cos(angle) * chroma;
        bucket.y += Math.sin(angle) * chroma;
        bucket.s += s * chroma;
        bucket.l += l * chroma;
    }

    const found = buckets.filter(b => b.weight > 0).sort((a, b) => b.weight - a.weight).map(b => ({
        weight: b.weight,
        h: (Math.atan2(b.y, b.x) * 180 / Math.PI + 360) % 360,
        s: b.s / b.weight,
        l: b.l / b.weight
    }));
    // A picture without color gets a grey theme
    const isGrey = !found.length || found.reduce((sum, f) => sum + f.weight, 0) < grey * 0.01;
    const main = isGrey ? { h: 220, s: 0.08, l: 0.5 } : found[0];

    const picked: Color[] = [main];
    for (const gap of [40, 20, 8]) {
        for (const f of isGrey ? [] : found) if (picked.length < 3 && f.weight > found[0].weight * 0.06 && picked.every(p => hueGap(p.h, f.h) >= gap)) picked.push(f);
    }
    while (picked.length < 3) picked.push({ h: (main.h + picked.length * 28) % 360, s: main.s, l: main.l });

    const sat = (c: Color, min: number) => isGrey ? 0.1 : clamp(c.s, min, 0.95);
    return [
        hslToHex({ h: main.h, s: sat(main, 0.5), l: clamp(main.l, 0.5, 0.62) }),
        ...picked.map(c => hslToHex({ h: c.h, s: sat(c, 0.5), l: clamp(c.l, 0.45, 0.66) })),
        hslToHex({ h: main.h, s: isGrey ? 0.08 : 0.42, l: 0.1 }),
        hslToHex({ h: main.h, s: isGrey ? 0.1 : 0.6, l: 0.93 })
    ].join(",");
}

export async function paletteFromFile(file: Blob) {
    const bitmap = await createImageBitmap(file, { resizeWidth: 64, resizeHeight: 64, resizeQuality: "medium" });
    const ctx = new OffscreenCanvas(64, 64).getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return makePalette(ctx.getImageData(0, 0, 64, 64).data);
}

/** A whole theme from one color: accent, three glows that go with it, and both bases */
export function paletteFromColor(hex: string) {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    const c = rgbToHsl(r, g, b);
    const grey = c.s < 0.12;
    const sat = (min: number) => grey ? c.s : clamp(c.s, min, 0.95);
    return [
        hex.toLowerCase(),
        hslToHex({ h: c.h, s: sat(0.55), l: clamp(c.l, 0.5, 0.64) }),
        hslToHex({ h: (c.h + 38) % 360, s: sat(0.5), l: 0.66 }),
        hslToHex({ h: (c.h + 310) % 360, s: sat(0.5), l: 0.56 }),
        hslToHex({ h: c.h, s: grey ? 0.06 : 0.42, l: 0.1 }),
        hslToHex({ h: c.h, s: grey ? 0.08 : 0.6, l: 0.93 })
    ].join(",");
}
