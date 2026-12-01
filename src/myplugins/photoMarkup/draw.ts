/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type Tool = "pen" | "marker" | "arrow" | "box" | "text" | "blur" | "crop";

export interface Point {
    x: number;
    y: number;
}

export interface Shape {
    tool: Exclude<Tool, "crop">;
    color: string;
    size: number;
    points: Point[];
    text?: string;
}

export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export const toRect = (a: Point, b: Point): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });

/** Keeps a selection inside of the picture. Null if hardly anything is left */
export function clampRect(rect: Rect, width: number, height: number): Rect | null {
    const x = Math.max(0, Math.floor(rect.x)), y = Math.max(0, Math.floor(rect.y));
    const right = Math.min(width, Math.ceil(rect.x + rect.width)), bottom = Math.min(height, Math.ceil(rect.y + rect.height));
    return right - x >= 8 && bottom - y >= 8 ? { x, y, width: right - x, height: bottom - y } : null;
}

/** Big blocks of one color each. Unlike a real blur, this can't be undone by anyone */
function pixelate(ctx: CanvasRenderingContext2D, source: HTMLCanvasElement, rect: Rect) {
    const area = clampRect(rect, source.width, source.height);
    if (!area) return;
    const block = Math.max(12, Math.round(Math.min(source.width, source.height) / 36));
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.ceil(area.width / block));
    small.height = Math.max(1, Math.ceil(area.height / block));
    const s = small.getContext("2d")!;
    s.imageSmoothingQuality = "high";
    s.drawImage(source, area.x, area.y, area.width, area.height, 0, 0, small.width, small.height);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, small.width, small.height, area.x, area.y, area.width, area.height);
    ctx.restore();
}

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, source: HTMLCanvasElement) {
    const { tool, color, size, points } = shape;
    const [a] = points, b = points.at(-1)!;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = ctx.lineJoin = "round";

    if (tool === "pen" || tool === "marker") {
        if (tool === "marker") {
            ctx.globalAlpha = 0.4;
            ctx.lineWidth = size * 3.5;
        }
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (let i = 1; i < points.length - 1; i++) ctx.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + points[i + 1].x) / 2, (points[i].y + points[i + 1].y) / 2);
        ctx.lineTo(b.x + (points.length === 1 ? 0.01 : 0), b.y);
        ctx.stroke();
    } else if (tool === "arrow") {
        const angle = Math.atan2(b.y - a.y, b.x - a.x), head = size * 4.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        for (const turn of [-0.5, 0.5]) {
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x - head * Math.cos(angle + turn), b.y - head * Math.sin(angle + turn));
        }
        ctx.stroke();
    } else if (tool === "box") {
        const r = toRect(a, b);
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.width, r.height, Math.min(size * 2, r.width / 2, r.height / 2));
        ctx.stroke();
    } else if (tool === "blur") {
        pixelate(ctx, source, toRect(a, b));
    } else if (tool === "text" && shape.text) {
        ctx.font = `700 ${size * 6}px "Segoe UI Variable", "Segoe UI", sans-serif`;
        ctx.textBaseline = "top";
        ctx.lineWidth = Math.max(1.5, size * 0.45);
        ctx.strokeStyle = color === "#ffffff" ? "rgb(0 0 0 / 0.75)" : "rgb(255 255 255 / 0.85)";
        shape.text.split("\n").forEach((line, i) => {
            ctx.strokeText(line, a.x, a.y + i * size * 7.2);
            ctx.fillText(line, a.x, a.y + i * size * 7.2);
        });
    }
    ctx.restore();
}

/** Blurs work on everything below them, so the order matters */
export function render(canvas: HTMLCanvasElement, image: CanvasImageSource & { width: number; height: number; }, shapes: Shape[]) {
    const width = image.width as number, height = image.height as number;
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0);
    for (const shape of shapes) drawShape(ctx, shape, canvas);
}

export function crop(canvas: HTMLCanvasElement, rect: Rect) {
    const area = clampRect(rect, canvas.width, canvas.height);
    if (!area) return null;
    const out = document.createElement("canvas");
    out.width = area.width;
    out.height = area.height;
    out.getContext("2d")!.drawImage(canvas, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
    return out;
}
