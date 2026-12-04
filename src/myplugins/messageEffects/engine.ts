/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const EFFECTS = ["confetti", "hearts", "balloons", "fireworks", "snow"] as const;
export type Effect = typeof EFFECTS[number];

const WORDS: [Effect, RegExp][] = [
    ["balloons", /\bhappy b(?:irth)?-?day\b|\bhbd\b/i],
    ["fireworks", /\bhappy new year\b/i],
    ["snow", /\bmerry christmas\b|\bhappy holidays\b|\blet it snow\b/i],
    ["hearts", /\bi love (?:you|u)\b|\bily\b|\bhappy valentine/i],
    ["confetti", /\bcongrat(?:s|z|ulations)\b|\bwe won\b|\bwoo+hoo+\b/i]
];

export function findEffect(text: string): Effect | null {
    if (!text || text.length > 400) return null;
    return WORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    color: string;
    spin: number;
    angle: number;
    life: number;
    delay: number;
}

const COLORS = ["#ff375f", "#ff9f0a", "#ffd60a", "#30d158", "#0a84ff", "#bf5af2", "#64d2ff"];
const DURATION = 4200;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)];

function make(effect: Effect, width: number, height: number): Particle[] {
    const base = (over: Partial<Particle>): Particle => ({ x: 0, y: 0, vx: 0, vy: 0, size: 8, color: pick(), spin: random(-0.2, 0.2), angle: random(0, 6), life: 1, delay: 0, ...over });
    const many = (n: number, f: (i: number) => Partial<Particle>) => Array.from({ length: n }, (_, i) => base(f(i)));
    switch (effect) {
        case "confetti":
            return many(150, i => ({ x: i % 2 ? 0 : width, y: height * 0.75, vx: (i % 2 ? 1 : -1) * random(4, 17), vy: random(-22, -8), size: random(6, 12) }));
        case "hearts":
            return many(46, () => ({ x: random(0.1, 0.9) * width, y: height + 30, vy: random(-5, -2.4), vx: random(-0.6, 0.6), size: random(14, 34), color: ["#ff375f", "#ff5c8f", "#ff8fab"][Math.floor(Math.random() * 3)], delay: random(0, 1400) }));
        case "balloons":
            return many(26, () => ({ x: random(0.05, 0.95) * width, y: height + 70, vy: random(-4.6, -2.8), vx: random(-0.5, 0.5), size: random(24, 42), delay: random(0, 900) }));
        case "snow":
            return many(130, () => ({ x: random(0, width), y: -20, vy: random(1.6, 4.2), vx: random(-0.8, 0.8), size: random(2, 5.5), color: "#ffffff", delay: random(0, 2200) }));
        case "fireworks":
            return Array.from({ length: 5 }).flatMap((_, b) => {
                const x = random(0.15, 0.85) * width, y = random(0.15, 0.5) * height, color = pick();
                return many(30, i => {
                    const angle = i / 30 * Math.PI * 2, speed = random(3, 8);
                    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: random(2.5, 4.5), color, delay: b * 520 };
                });
            });
    }
}

function draw(ctx: CanvasRenderingContext2D, effect: Effect, p: Particle) {
    ctx.fillStyle = ctx.strokeStyle = p.color;
    ctx.translate(p.x, p.y);
    if (effect === "confetti") {
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (effect === "hearts") {
        ctx.scale(p.size / 20, p.size / 20);
        ctx.beginPath();
        ctx.moveTo(0, 7);
        ctx.bezierCurveTo(-13, -2, -7, -12, 0, -5);
        ctx.bezierCurveTo(7, -12, 13, -2, 0, 7);
        ctx.fill();
    } else if (effect === "balloons") {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.8, p.size, 0, 0, 7);
        ctx.fill();
        ctx.globalAlpha *= 0.6;
        ctx.beginPath();
        ctx.moveTo(0, p.size);
        ctx.quadraticCurveTo(6, p.size * 1.6, 0, p.size * 2.2);
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.ellipse(-p.size * 0.28, -p.size * 0.4, p.size * 0.14, p.size * 0.26, 0.5, 0, 7);
        ctx.fill();
    } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, 7);
        ctx.fill();
    }
}

let stopCurrent: (() => void) | null = null;

export function play(effect: Effect) {
    stopCurrent?.();
    const canvas = document.createElement("canvas");
    canvas.className = "vc-effects";
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2500;pointer-events:none";
    const width = canvas.width = innerWidth, height = canvas.height = innerHeight;
    const ctx = canvas.getContext("2d")!;
    const particles = make(effect, width, height);
    document.body.append(canvas);

    const started = performance.now();
    let last = started, frame = 0;
    const stop = stopCurrent = () => {
        cancelAnimationFrame(frame);
        canvas.remove();
        if (stopCurrent === stop) stopCurrent = null;
    };

    const gravity = effect === "confetti" ? 0.42 : effect === "fireworks" ? 0.06 : 0;
    const drag = effect === "confetti" ? 0.985 : effect === "fireworks" ? 0.965 : 1;
    const step = (now: number) => {
        // 60 pictures a second, also on very fast screens
        if (now - last < 15) {
            frame = requestAnimationFrame(step);
            return;
        }
        const time = now - started;
        // Frames get skipped while Discord is busy
        const dt = Math.min(3, (now - last) / 16.7);
        last = now;
        if (time > DURATION + 2400 || !canvas.isConnected) return stop();
        ctx.clearRect(0, 0, width, height);
        let alive = false;
        for (const p of particles) {
            if (time < p.delay) {
                alive = true;
                continue;
            }
            p.vy += gravity * dt;
            p.vx *= drag ** dt;
            p.vy *= effect === "fireworks" ? drag ** dt : 1;
            p.x += (p.vx + (effect === "snow" || effect === "hearts" || effect === "balloons" ? Math.sin(time / 500 + p.angle) * 0.7 : 0)) * dt;
            p.y += p.vy * dt;
            p.angle += p.spin * dt;
            if (effect === "fireworks") p.life -= 0.014 * dt;
            else if (time > DURATION) p.life -= 0.02 * dt;
            const gone = p.life <= 0 || (p.vy > 0 ? p.y > height + 60 : p.y < -120);
            if (gone) continue;
            alive = true;
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, p.life)) * (effect === "snow" ? 0.85 : 0.95);
            draw(ctx, effect, p);
            ctx.restore();
        }
        if (!alive) return stop();
        frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
}

export const stopEffects = () => stopCurrent?.();
