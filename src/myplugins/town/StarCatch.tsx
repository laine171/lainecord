/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SheetButton } from "@components/GlassSheet";
import { useEffect, useRef, useState } from "@webpack/common";

import { drawAvatar, star } from "../lobby/avatar/drawAvatar";
import type { Avatar } from "../lobby/avatar/options";

export const W = 640;
export const H = 380;
const SECONDS = 25;

interface Thing {
    x: number;
    y: number;
    v: number;
    kind: "star" | "gold" | "rock";
}

export interface Round {
    left: number;
    x: number;
    to: number;
    score: number;
    hurt: number;
    facing: number;
    moving: boolean;
    things: Thing[];
    next: number;
}

export const newRound = (): Round => ({ left: SECONDS, x: W / 2, to: W / 2, score: 0, hurt: 0, facing: 1, moving: false, things: [], next: 0.2 });

export function step(r: Round, dt: number, keys: number, random: () => number) {
    if (r.left <= 0) return;
    r.left = Math.max(0, r.left - dt);
    r.hurt = Math.max(0, r.hurt - dt);
    const before = r.x;
    if (keys) r.to = r.x += keys * 420 * dt;
    else r.x += Math.max(-520 * dt, Math.min(520 * dt, r.to - r.x));
    r.x = Math.max(30, Math.min(W - 30, r.x));
    r.to = Math.max(30, Math.min(W - 30, r.to));
    r.moving = Math.abs(r.x - before) > 0.4;
    if (r.moving) r.facing = r.x < before ? -1 : 1;

    r.next -= dt;
    const late = 1 - r.left / SECONDS;
    if (r.next <= 0) {
        const roll = random();
        r.things.push({ x: 30 + random() * (W - 60), y: -20, v: 150 + late * 130 + random() * 70, kind: roll > 0.93 ? "gold" : roll > 0.74 ? "rock" : "star" });
        r.next = 0.52 - late * 0.24;
    }
    r.things = r.things.filter(t => {
        t.y += t.v * dt;
        if (t.y > H - 112 && t.y < H - 30 && Math.abs(t.x - r.x) < 36) {
            if (t.kind === "rock") {
                r.score = Math.max(0, r.score - 2);
                r.hurt = 0.6;
            } else r.score += t.kind === "gold" ? 3 : 1;
            return false;
        }
        return t.y < H + 30;
    });
}

function draw(ctx: CanvasRenderingContext2D, r: Round, avatar: Avatar, time: number) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1b1747");
    g.addColorStop(1, "#5b3a8f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 50; i++) {
        ctx.fillStyle = `rgb(255 255 255 / ${0.2 + 0.3 * Math.abs(Math.sin(time + i))})`;
        ctx.fillRect((i * 137) % W, (i * 71) % (H - 80), 2, 2);
    }
    ctx.fillStyle = "#3a2566";
    ctx.beginPath();
    ctx.ellipse(W / 2, H + 60, W * 0.75, 100, 0, 0, 7);
    ctx.fill();
    for (const t of r.things) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(time * 2 + t.x);
        if (t.kind === "rock") {
            ctx.fillStyle = "#8d879c";
            ctx.beginPath();
            ctx.roundRect(-14, -12, 28, 25, 10);
            ctx.fill();
            ctx.fillStyle = "#6c667a";
            ctx.beginPath();
            ctx.arc(4, 3, 5, 0, 7);
            ctx.fill();
        } else star(ctx, 0, 0, t.kind === "gold" ? 20 : 14, t.kind === "gold" ? "#ffd23d" : "#bfe6ff");
        ctx.restore();
    }
    ctx.save();
    ctx.translate(r.x, H - 26);
    if (r.hurt) ctx.translate(Math.sin(time * 60) * 4, 0);
    drawAvatar(ctx, avatar, { time, walking: r.moving, facing: r.facing, mood: r.hurt ? "sad" : "happy" });
    ctx.restore();
    ctx.fillStyle = "#fff";
    ctx.font = '800 24px "Segoe UI Variable", "Segoe UI", sans-serif';
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(`★ ${r.score}`, 18, 14);
    ctx.textAlign = "right";
    ctx.fillText(`${Math.ceil(r.left)}`, W - 18, 14);
}

export function StarCatch({ avatar, best, playsLeft, onDone }: { avatar: Avatar; best: number; playsLeft: number; onDone(score: number): string; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const round = useRef<Round | null>(null);
    const keys = useRef(0);
    const [state, setState] = useState<"ready" | "playing" | string>("ready");

    useEffect(() => {
        const ctx = ref.current?.getContext("2d");
        if (!ctx) return;
        let id = 0, last = 0;
        const loop = (now: number) => {
            // 60 pictures a second, also on very fast screens
            if (last && now - last < 15) {
                id = requestAnimationFrame(loop);
                return;
            }
            const r = round.current;
            ctx.setTransform(2, 0, 0, 2, 0, 0);
            if (r && state === "playing") {
                step(r, Math.min(0.05, last ? (now - last) / 1000 : 0), keys.current, Math.random);
                draw(ctx, r, avatar, now / 1000);
                if (r.left <= 0) return setState(onDone(r.score));
            } else draw(ctx, r ?? newRound(), avatar, now / 1000);
            last = now;
            id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(id);
    }, [state]);

    useEffect(() => {
        const held = new Set<string>();
        const set = () => keys.current = +(held.has("arrowright") || held.has("d")) - +(held.has("arrowleft") || held.has("a"));
        const down = (e: KeyboardEvent) => {
            held.add(e.key.toLowerCase());
            set();
        };
        const up = (e: KeyboardEvent) => {
            held.delete(e.key.toLowerCase());
            set();
        };
        const clear = () => {
            held.clear();
            set();
        };
        window.addEventListener("keydown", down, true);
        window.addEventListener("keyup", up, true);
        window.addEventListener("blur", clear);
        return () => {
            window.removeEventListener("keydown", down, true);
            window.removeEventListener("keyup", up, true);
            window.removeEventListener("blur", clear);
        };
    }, []);

    const playing = state === "playing";
    return (
        <div className="vc-town-arcade">
            <canvas
                ref={ref}
                width={W * 2}
                height={H * 2}
                role="img"
                aria-label="Star Catch. Move with the arrow keys or the mouse"
                onPointerMove={e => {
                    const b = e.currentTarget.getBoundingClientRect();
                    if (round.current) round.current.to = (e.clientX - b.left) / b.width * W;
                }}
            />
            {!playing && (
                <div className="vc-town-arcade-start">
                    <b>{state === "ready" ? "Star Catch" : state}</b>
                    <p>Catch the stars, and stay away from the rocks. Golden stars count three times.</p>
                    <p>{playsLeft > 0 ? `${playsLeft} more ${playsLeft === 1 ? "game earns" : "games earn"} coins today.` : "You earned all of today's coins, but you can keep playing."} Your best: {best}</p>
                    <SheetButton primary data-autofocus onClick={() => {
                        round.current = newRound();
                        setState("playing");
                    }}>{state === "ready" ? "Play" : "Play again"}</SheetButton>
                </div>
            )}
        </div>
    );
}
