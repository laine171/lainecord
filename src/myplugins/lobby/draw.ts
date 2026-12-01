/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { drawAvatar, drawPet } from "./avatar/drawAvatar";
import type { Avatar } from "./avatar/options";
import { getAvatar as getLook, getDefault } from "./avatar/store";
import { drawParty, getEventThings, LobbyEvent } from "./events";
import { HEIGHT, Layout, Spot, Walker, World } from "./world";

export interface Look {
    accent: string;
    glows: [string, string, string];
    /** Base color of the theme */
    base: string;
    light: boolean;
    /** 0 at night, 1 during the day */
    day: number;
    season: "winter" | "spring" | "autumn" | null;
    event?: LobbyEvent | null;
}

export interface View {
    scale: number;
    x: number;
    y: number;
}

export interface Camera {
    zoom: number;
    /** What is in the middle, from 0 to 1 */
    x: number;
    y: number;
}

/** How light it is outside */
export function getDaylight(date: Date) {
    const h = date.getHours() + date.getMinutes() / 60;
    if (h >= 8 && h <= 18) return 1;
    if (h >= 6 && h < 8) return (h - 6) / 2;
    if (h > 18 && h <= 20.5) return 1 - (h - 18) / 2.5;
    return 0;
}

export function getSeason(date: Date): Look["season"] {
    const m = date.getMonth();
    if (m === 11 || m < 2) return "winter";
    if (m >= 2 && m <= 4) return "spring";
    return m >= 8 && m <= 10 ? "autumn" : null;
}

export const MAX_ZOOM = 3;

/** The world fills everything. Zoomed in, it can't be moved out of sight */
export function getView(width: number, height: number, worldWidth: number, camera: Camera = { zoom: 1, x: 0.5, y: 0.5 }): View {
    const fit = Math.min(width / worldWidth, height / HEIGHT);
    const scale = fit * camera.zoom;
    const place = (size: number, world: number, at: number) => {
        const full = world * scale;
        if (full <= size) return (size - full) / 2;
        return Math.min(0, Math.max(size - full, size / 2 - at * full));
    };
    return { scale, x: place(width, worldWidth, camera.x), y: place(height, HEIGHT, camera.y) };
}

type Ctx = CanvasRenderingContext2D;

const pictures = new Map<string, HTMLImageElement>();

export function getPicture(url: string | undefined) {
    if (!url) return null;
    let img = pictures.get(url);
    if (!img) {
        if (pictures.size > 200) pictures.delete(pictures.keys().next().value!);
        img = new Image();
        img.src = url;
        pictures.set(url, img);
    }
    return img.complete && img.naturalWidth ? img : null;
}

export const mix = (a: string, b: string, percent: number) => {
    const p = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
    return "#" + [1, 3, 5].map(i => Math.round(p(a, i) * (1 - percent) + p(b, i) * percent).toString(16).padStart(2, "0")).join("");
};

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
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

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number, squash = 0.55) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, color + Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, "0"));
    g.addColorStop(1, color + "00");
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
}

interface Colors {
    ground: string;
    park: string;
    road: string;
    water: string;
    pad: string;
    tree: string;
    ink: string;
    label: string;
}

function getColors({ glows, base, light, day }: Look): Colors {
    if (light) {
        const ground = mix(base, "#ffffff", 0.3);
        return { ground, park: mix(ground, "#9edba8", 0.5), road: "#ffffff", water: mix("#b9defc", glows[0], 0.12), pad: "rgb(255 255 255 / 0.85)", tree: "#69bf7c", ink: "#1c1a24", label: "rgb(255 255 255 / 0.95)" };
    }
    const ground = mix(mix(base, "#3a3454", 0.42), "#ffffff", 0.02 + day * 0.05);
    return { ground, park: mix(ground, "#2f8a5a", 0.36), road: mix(ground, "#ffffff", 0.1), water: mix(mix("#3a5fb0", glows[2], 0.3), base, 0.5), pad: "rgb(255 255 255 / 0.08)", tree: mix("#2f9463", glows[1], 0.08), ink: "#ffffff", label: "rgb(14 12 20 / 0.82)" };
}

function ground(ctx: Ctx, layout: Layout, c: Colors, look: Look, view: View, width: number, height: number) {
    // Past the edges too, for windows that are higher than the world
    const left = -view.x / view.scale, top = -view.y / view.scale, w = width / view.scale, h = height / view.scale;
    ctx.fillStyle = c.ground;
    ctx.fillRect(left, top, w, h);
    const W = layout.width;
    glow(ctx, W * 0.15, 120, W * 0.4, look.glows[0], look.light ? 0.2 : 0.22, 0.7);
    glow(ctx, W * 0.9, 500, W * 0.4, look.glows[2], look.light ? 0.16 : 0.2, 0.7);

    // A lake along the top, with the sky in it
    ctx.fillStyle = c.water;
    ctx.beginPath();
    ctx.moveTo(left - 20, top - 20);
    ctx.lineTo(left - 20, 70);
    ctx.bezierCurveTo(W * 0.2, 118, W * 0.32, 44, W * 0.5, 66);
    ctx.bezierCurveTo(W * 0.68, 90, W * 0.8, 112, left + w + 20, 62);
    ctx.lineTo(left + w + 20, top - 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = look.light ? "rgb(255 255 255 / 0.9)" : "rgb(255 255 255 / 0.12)";
    ctx.lineWidth = 7;
    ctx.stroke();

    const { arcade, stage, nap, cabin, fires } = layout;
    ellipse(ctx, nap.x, nap.y + 14, 190, 92, c.park);
    ellipse(ctx, cabin.x + 20, cabin.y + 6, 200, 96, c.park);
    ellipse(ctx, W * 0.5, 148, 190, 54, c.park);

    // One smooth way past all of them
    const stops = layout.wide ? [arcade, nap, fires[0], stage, cabin] : [arcade, fires[0], stage];
    const road = (points: Spot[]) => {
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
            const a = points[i - 1], b = points[i], mid = (a.x + b.x) / 2;
            ctx.bezierCurveTo(mid, a.y, mid, b.y, b.x, b.y);
        }
        ctx.stroke();
    };
    ctx.strokeStyle = c.road;
    ctx.lineWidth = 30;
    ctx.lineCap = "round";
    road(stops.map(s => ({ x: s.x, y: s.y + 62 })));
    if (!layout.wide) road([{ x: nap.x, y: nap.y + 30 }, { x: fires[0].x, y: fires[0].y + 62 }, { x: cabin.x, y: cabin.y + 30 }]);

    const pad = (p: Spot, rx: number, ry: number) => ellipse(ctx, p.x, p.y, rx, ry, c.pad);
    pad({ x: arcade.x, y: arcade.y + 34 }, 172, 74);
    pad({ x: stage.x, y: stage.y + 40 }, 172, 78);
    pad({ x: fires[0].x, y: fires[0].y + 6 }, 150, 78);
}

function tree(ctx: Ctx, x: number, y: number, size: number, c: Colors, time: number, season: Look["season"]) {
    const sway = Math.sin(time * 0.8 + x) * 1.2;
    const leaf = season === "autumn" ? mix(c.tree, "#e08a3c", 0.7) : season === "spring" ? mix(c.tree, "#ffb3d1", 0.55) : season === "winter" ? mix(c.tree, "#ffffff", 0.35) : c.tree;
    ellipse(ctx, x, y, size * 0.42, size * 0.14, "rgb(0 0 0 / 0.16)");
    box(ctx, x - size * 0.06, y - size * 0.42, size * 0.12, size * 0.42, 3, "#7d5f49");
    ellipse(ctx, x + sway, y - size * 0.74, size * 0.4, size * 0.42, mix(leaf, "#000000", 0.12));
    ellipse(ctx, x + sway - size * 0.07, y - size * 0.82, size * 0.31, size * 0.31, leaf);
}

/** Text stays readable when the world is small */
let textScale = 1;

function pill(ctx: Ctx, x: number, y: number, text: string, c: Colors, bold = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(textScale, textScale);
    ctx.font = `${bold ? 700 : 600} 14px "Segoe UI Variable", "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(text).width + 20;
    box(ctx, -w / 2, -12, w, 24, 12, c.label);
    ctx.fillStyle = c.ink;
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
    return { x: x - w * textScale / 2, y: y - 12 * textScale, w: w * textScale, h: 24 * textScale };
}

const PIN: Record<string, (ctx: Ctx) => void> = {
    arcade: ctx => {
        ctx.roundRect(-9, -5, 18, 11, 5.5);
        ctx.moveTo(-5.5, 0.5);
        ctx.lineTo(-1.5, 0.5);
        ctx.moveTo(-3.5, -1.5);
        ctx.lineTo(-3.5, 2.5);
        ctx.moveTo(4, 0);
        ctx.lineTo(4.1, 0);
    },
    stage: ctx => {
        ctx.moveTo(-2, 5);
        ctx.lineTo(-2, -6);
        ctx.lineTo(6, -8);
        ctx.lineTo(6, 3);
        ctx.moveTo(-2, 5);
        ctx.arc(-4.5, 5, 2.5, 0, 7);
        ctx.moveTo(6, 3);
        ctx.arc(3.5, 3, 2.5, 0, 7);
    },
    nap: ctx => {
        ctx.moveTo(7, 3);
        ctx.arc(0, 0, 7.5, 0.4, Math.PI * 1.45, false);
        ctx.bezierCurveTo(-1, -2, 1, 4, 7, 3);
    },
    cabin: ctx => {
        ctx.arc(0, 0, 7.5, 0, 7);
        ctx.moveTo(-3.5, 0);
        ctx.lineTo(3.5, 0);
    }
};

function pin(ctx: Ctx, x: number, y: number, kind: string, color: string, active: boolean) {
    ctx.save();
    ctx.translate(x, y);
    const s = textScale * (active ? 1.12 : 1);
    ctx.scale(s, s);
    ellipse(ctx, 0, 24, 8, 3, "rgb(0 0 0 / 0.22)");
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 17, Math.PI * 0.72, Math.PI * 2.28);
    ctx.lineTo(0, 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.2;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    PIN[kind](ctx);
    ctx.stroke();
    ctx.restore();
}

const PIN_COLORS: Record<string, string> = { arcade: "#ff5a5f", stage: "#a05bff", nap: "#e0a423", cabin: "#d6406b" };

function arcade(ctx: Ctx, { x, y }: Spot, time: number) {
    [-84, -28, 28, 84].forEach((dx, i) => {
        const color = ["#ff5a5f", "#34c779", "#3a9bff", "#ffb02e"][i];
        ellipse(ctx, x + dx, y + 2, 27, 8, "rgb(0 0 0 / 0.16)");
        box(ctx, x + dx - 21, y - 76, 42, 78, 10, mix(color, "#1d1b26", 0.3));
        box(ctx, x + dx - 16, y - 66, 32, 30, 6, "#14121c");
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(time * 3 + i * 2);
        box(ctx, x + dx - 12 + (time * 10 + i * 9) % 18, y - 56 + Math.sin(time * 2.4 + i) * 6, 6, 6, 2, color);
        ctx.globalAlpha = 1;
        box(ctx, x + dx - 16, y - 29, 32, 7, 3.5, "rgb(255 255 255 / 0.35)");
    });
}

function stage(ctx: Ctx, { x, y }: Spot, look: Look, time: number, busy: boolean) {
    ellipse(ctx, x, y + 6, 142, 30, "rgb(0 0 0 / 0.16)");
    box(ctx, x - 128, y - 14, 256, 20, 10, mix(look.accent, "#1d1b26", 0.45));
    ellipse(ctx, x, y - 14, 128, 25, mix(look.accent, "#ffffff", 0.12));
    for (const side of [-1, 1]) {
        box(ctx, x + side * 104 - 17, y - 80, 34, 62, 9, "#25222f");
        const beat = busy ? Math.abs(Math.sin(time * 5)) * 2 : 0;
        ellipse(ctx, x + side * 104, y - 40, 11 + beat, 11 + beat, "#4a4658");
        ellipse(ctx, x + side * 104, y - 63, 6, 6, "#4a4658");
    }
    if (!busy) return;
    ctx.font = "22px Segoe UI Symbol, sans-serif";
    ctx.textAlign = "center";
    for (let i = 0; i < 3; i++) {
        const t = (time * 0.3 + i / 3) % 1;
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.9;
        ctx.fillStyle = look.light ? look.accent : "#ffffff";
        ctx.fillText(i % 2 ? "♪" : "♫", x + (i - 1) * 46 + Math.sin(time + i * 2) * 12, y - 24 - t * 56);
    }
    ctx.globalAlpha = 1;
}

function hammock(ctx: Ctx, { x, y }: Spot, c: Colors, time: number, season: Look["season"]) {
    tree(ctx, x - 116, y - 8, 92, c, time, season);
    tree(ctx, x + 116, y - 8, 92, c, time + 2, season);
    ctx.strokeStyle = "rgb(255 255 255 / 0.85)";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - 112, y - 44);
    ctx.quadraticCurveTo(x, y - 8 + Math.sin(time * 0.9) * 2, x + 112, y - 44);
    ctx.stroke();
}

function cabin(ctx: Ctx, { x, y }: Spot, look: Look) {
    const wall = look.light ? "#f2e3d2" : "#6a5548";
    ellipse(ctx, x, y - 8, 112, 22, "rgb(0 0 0 / 0.16)");
    box(ctx, x - 84, y - 74, 168, 66, 8, wall);
    ctx.fillStyle = mix(look.accent, "#1d1b26", 0.28);
    ctx.beginPath();
    ctx.moveTo(x - 98, y - 70);
    ctx.quadraticCurveTo(x, y - 142, x + 98, y - 70);
    ctx.closePath();
    ctx.fill();
    for (const dx of [-48, 48]) {
        if (!look.light) glow(ctx, x + dx, y - 44, 50, "#ffcf70", 0.45 - look.day * 0.25, 0.9);
        box(ctx, x + dx - 15, y - 60, 30, 26, 7, "#ffdf9a");
    }
    box(ctx, x - 15, y - 54, 30, 46, [10, 10, 4, 4], mix(wall, "#000000", 0.35));
}

function fire(ctx: Ctx, at: Spot, look: Look, time: number, index: number) {
    glow(ctx, at.x, at.y, 170 + Math.sin(time * 6 + index) * 5, "#ff9f3a", look.light ? 0.28 : 0.46 - look.day * 0.14);
    ellipse(ctx, at.x, at.y + 2, 32, 12, "rgb(0 0 0 / 0.22)");
    ctx.lineCap = "round";
    ctx.lineWidth = 9;
    for (const s of [-1, 1]) {
        ctx.strokeStyle = s < 0 ? "#7a5136" : "#925f40";
        ctx.beginPath();
        ctx.moveTo(at.x - 22 * s, at.y + 4);
        ctx.lineTo(at.x + 18 * s, at.y - 5);
        ctx.stroke();
    }
    ([["#ff6a2b", 20, 54], ["#ffa52e", 14, 40], ["#ffe08a", 8, 24]] as const).forEach(([color, w, h], i) => {
        const wave = Math.sin(time * (5 + i * 2) + index * 2 + i) * 3;
        const tall = h + Math.sin(time * 8 + i + index) * 4;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(at.x - w, at.y - 6);
        ctx.bezierCurveTo(at.x - w, at.y - tall * 0.6, at.x - w * 0.2 + wave, at.y - tall * 0.6, at.x + wave, at.y - 6 - tall);
        ctx.bezierCurveTo(at.x + w * 0.3 + wave, at.y - tall * 0.7, at.x + w, at.y - tall * 0.5, at.x + w, at.y - 6);
        ctx.quadraticCurveTo(at.x, at.y + 4, at.x - w, at.y - 6);
        ctx.fill();
    });
}

function weather(ctx: Ctx, look: Look, time: number, view: View, width: number, height: number) {
    if (!look.season) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const ratio = width ? ctx.canvas.width / width : 1;
    ctx.scale(ratio, ratio);
    const fall = look.season === "winter" ? 26 : 34;
    ctx.fillStyle = look.season === "winter" ? (look.light ? "#c9d8f0" : "#ffffff") : look.season === "spring" ? "#ff9ec2" : "#e08a3c";
    for (let i = 0; i < 26; i++) {
        const x = ((i * 137.5 + Math.sin(time * 0.5 + i) * 26 + time * 8) % (width + 20)) - 10;
        const y = ((i * 89.3 + time * (fall + i % 5 * 6)) % (height + 20)) - 10;
        ctx.globalAlpha = 0.28 + i % 4 * 0.1;
        ctx.beginPath();
        if (look.season === "winter") ctx.arc(x, y, 1.4 + i % 3 * 0.7, 0, 7);
        else ctx.ellipse(x, y, 4, 2.2, time + i, 0, 7);
        ctx.fill();
    }
    ctx.restore();
}

const STATUS: Record<string, string> = { online: "#2fb552", idle: "#f0b132", dnd: "#e0352b", streaming: "#7a4fd6" };
const EMOTES: Record<string, string> = { wave: "👋", heart: "❤️", laugh: "😂", party: "🎉", fire: "🔥" };

function walker(ctx: Ctx, w: Walker, time: number, active: boolean, size: number) {
    const { person, seed } = w;
    const still = !w.walking;
    const t = time + seed * 30;
    const look: Avatar | null = getLook(person.id, person.me);
    const clothes = look ?? getDefault(person.id);
    const pose = {
        time: t,
        walking: w.walking,
        sitting: still && w.place === "fire",
        sleeping: still && w.place === "nap",
        dancing: still && w.place === "stage",
        waving: w.emoteLeft > 0 && w.emote === "wave",
        talking: w.talking,
        mood: w.emoteLeft > 0 ? (w.emote === "heart" ? "love" as const : "happy" as const) : "normal" as const,
        facing: w.facing
    };

    ctx.save();
    ctx.globalAlpha = w.shown;
    ctx.translate(w.x, w.y);
    const pop = (0.6 + 0.4 * w.shown) * size;
    ctx.scale(pop, pop);
    ellipse(ctx, pose.sleeping ? 10 * w.facing : 0, 1, pose.sleeping ? 36 : 20, 7, "rgb(0 0 0 / 0.2)");
    if (active || w.talking) {
        ctx.strokeStyle = w.talking ? "#43d675" : "#ffffff";
        ctx.lineWidth = 4;
        if (w.talking) ctx.globalAlpha = w.shown * (0.65 + 0.35 * Math.sin(time * 9));
        ctx.beginPath();
        ctx.ellipse(0, 1, 30, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = w.shown;
    }
    if (look?.pet) {
        ctx.save();
        ctx.translate(-36 * w.facing, 4);
        ctx.scale(w.facing < 0 ? -1 : 1, 1);
        drawPet(ctx, look.pet, t);
        ctx.restore();
    }
    if (person.birthday) drawParty(ctx, 0, 0, 1, t);
    drawAvatar(ctx, clothes, pose, look ? undefined : { image: getPicture(person.avatar), letter: [...person.name][0] ?? "?" });
    ctx.restore();

    // What they say
    ctx.save();
    ctx.globalAlpha = w.shown;
    const top = w.y - (pose.sleeping ? 46 : pose.sitting ? 82 : 92) * size;
    const said = w.emoteLeft > 0 ? EMOTES[w.emote] : null;
    if (said || person.typing || person.unread) {
        const bounce = Math.sin(time * 3 + seed * 6) * 2;
        ctx.translate(w.x + 20, top + bounce);
        const width = person.typing && !said ? 44 : 38;
        box(ctx, -width / 2, -30, width, 30, 15, "#ffffff");
        ctx.beginPath();
        ctx.moveTo(-9, -5);
        ctx.lineTo(3, -3);
        ctx.lineTo(-12, 8);
        ctx.closePath();
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        if (said) {
            ctx.font = '17px "Segoe UI Emoji", sans-serif';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#000000";
            ctx.fillText(said, 0, -14);
        } else if (person.typing) for (let i = 0; i < 3; i++) ellipse(ctx, -10 + i * 10, -15 - Math.max(0, Math.sin(time * 7 - i)) * 4, 3.2, 3.2, "#8a8794");
        else ellipse(ctx, 0, -15, 6.5, 6.5, "#f0447c");
    } else if (pose.sleeping) {
        ctx.font = '700 15px "Segoe UI", sans-serif';
        ctx.fillStyle = "#ffffff";
        for (let i = 0; i < 2; i++) {
            const n = (time * 0.35 + i / 2 + seed) % 1;
            ctx.globalAlpha = w.shown * Math.sin(n * Math.PI);
            ctx.fillText("z", w.x + 34 * w.facing + n * 12, top + 22 - n * 26);
        }
    }
    ctx.restore();
}

interface Area {
    x: number;
    y: number;
    w: number;
    h: number;
}

const overlaps = (a: Area, b: Area) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Names never cover each other. Whoever is in front or wants something from you comes first */
export function placeLabels(walkers: Walker[], taken: Area[], measure: (text: string) => number, scale: number, active: string | null) {
    const rank = (w: Walker) => w.person.id === active ? 0 : w.person.unread || w.person.typing ? 1 : w.person.me ? 2 : 3;
    const used = [...taken];
    const labels: { walker: Walker; text: string; x: number; y: number; w: number; }[] = [];
    for (const walker of [...walkers].sort((a, b) => rank(a) - rank(b) || b.y - a.y)) {
        const on = walker.person.id === active;
        let text = walker.person.me ? "You" : walker.person.name;
        if (!on && text.length > 12) text = text.slice(0, 11).trimEnd() + "…";
        if (walker.person.flame > 1) text += ` 🔥${walker.person.flame}`;
        const w = (measure(text) + 34) * scale, h = 22 * scale;
        const area = { x: walker.x - w / 2, y: walker.y + 10, w, h };
        if (!on && used.some(u => overlaps(u, area))) continue;
        // Nor somebody's face
        const covers = walkers.some(o => o !== walker && o.y > walker.y + 4 && overlaps(area, { x: o.x - 20, y: o.y - 84, w: 40, h: 46 }));
        if (!on && covers && rank(walker) > 1) continue;
        used.push(area);
        labels.push({ walker, text, x: walker.x, y: walker.y + 10, w: w / scale });
    }
    return labels;
}

export interface DrawOptions {
    time: number;
    look: Look;
    /** Id of who the pointer is on */
    active: string | null;
    camera?: Camera;
}

export function draw(canvas: HTMLCanvasElement, world: World, { time, look, active, camera }: DrawOptions) {
    const ctx = canvas.getContext("2d")!;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const ratio = canvas.width / Math.max(1, width);
    const { layout } = world;
    const view = getView(width, height, layout.width, camera);
    const c = getColors(look);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!(view.scale > 0)) return;

    textScale = Math.min(1.7, Math.max(0.6, 0.94 / view.scale));
    ctx.setTransform(view.scale * ratio, 0, 0, view.scale * ratio, view.x * ratio, view.y * ratio);
    ground(ctx, layout, c, look, view, width, height);

    const walkers = [...world.walkers.values()];
    const W = layout.width;
    const things: [y: number, paint: () => void][] = [
        [layout.arcade.y, () => arcade(ctx, layout.arcade, time)],
        [layout.stage.y, () => stage(ctx, layout.stage, look, time, walkers.some(w => w.place === "stage"))],
        [layout.nap.y - 6, () => hammock(ctx, layout.nap, c, time, look.season)],
        [layout.cabin.y - 8, () => cabin(ctx, layout.cabin, look)],
        ...([[0.44, 150, 84], [0.5, 138, 70], [0.565, 154, 92], [0.03, 330, 96], [0.975, 250, 90], [0.4, 560, 78], [0.63, 566, 84]] as const).map(([x, y, s]): [number, () => void] => [y, () => tree(ctx, W * x, y, s, c, time, look.season)]),
        ...getEventThings(ctx, layout, look.event ?? null, time),
        ...world.data.fires.map((_, i): [number, () => void] => [layout.fires[i].y, () => fire(ctx, layout.fires[i], look, time, i)]),
        ...walkers.map((w): [number, () => void] => [w.y, () => walker(ctx, w, time, active === w.person.id, world.personScale)])
    ];
    for (const [, paint] of things.sort((a, b) => a[0] - b[0])) paint();

    // Everything that is read comes last, on top
    const busy = (place: string) => walkers.some(w => w.place === place);
    for (const [kind, at, up] of [["arcade", layout.arcade, 112], ["stage", layout.stage, 116], ["nap", layout.nap, 122], ["cabin", layout.cabin, 150]] as const) pin(ctx, at.x, at.y - up, kind, PIN_COLORS[kind], busy(kind));
    const taken = world.data.fires.map((f, i) => {
        const name = f.name.length > 26 ? f.name.slice(0, 25).trimEnd() + "…" : f.name;
        return pill(ctx, layout.fires[i].x, layout.fires[i].y + 30, name, c, true);
    });

    ctx.font = '600 13px "Segoe UI Variable", "Segoe UI", sans-serif';
    for (const label of placeLabels(walkers, taken, t => ctx.measureText(t).width, textScale, active)) {
        ctx.save();
        ctx.globalAlpha = label.walker.shown;
        ctx.translate(label.x, label.y);
        ctx.scale(textScale, textScale);
        const { w } = label;
        box(ctx, -w / 2, 0, w, 22, 11, c.label);
        ellipse(ctx, -w / 2 + 11, 11, 4, 4, STATUS[label.walker.person.status] ?? "#80848e");
        ctx.font = '600 13px "Segoe UI Variable", "Segoe UI", sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = c.ink;
        ctx.fillText(label.text, -w / 2 + 20, 11.5);
        ctx.restore();
    }
    weather(ctx, look, time, view, width, height);
}
