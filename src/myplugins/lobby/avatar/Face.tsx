/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useRef } from "@webpack/common";

import { drawAvatar } from "./drawAvatar";
import { getAvatar, settings } from "./store";

/** The head of somebody's avatar, which talks when they do. Null without one, so their picture can be shown instead */
export function Face({ userId, me, size, speaking }: { userId: string; me: boolean; size: number; speaking: boolean; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const { inCalls } = settings.use(["people", "mine", "inCalls"]);
    const avatar = inCalls ? getAvatar(userId, me) : null;

    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx || !avatar) return;
        let id = 0;
        const paint = (time: number, talking: boolean) => {
            const s = canvas.width / 66;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.translate(canvas.width / 2, canvas.height / 2 + 64 * s);
            ctx.scale(s, s);
            drawAvatar(ctx, avatar, { time, talking, mood: "normal" });
        };
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!speaking || still) return paint(1, speaking);
        let last = 0;
        // 30 pictures a second are plenty for talking, also on very fast screens
        const loop = (now: number) => {
            if (now - last >= 32) {
                last = now;
                paint(now / 1000, true);
            }
            id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(id);
    });

    if (!avatar) return null;
    return <canvas ref={ref} className="vc-ava-face" data-speaking={speaking} width={size * 2} height={size * 2} style={{ width: size, height: size }} aria-hidden />;
}
