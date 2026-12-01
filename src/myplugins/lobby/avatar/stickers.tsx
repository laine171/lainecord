/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet, SheetButton } from "@components/GlassSheet";
import { SelectedChannelStore, showToast, useEffect, useRef } from "@webpack/common";

import { attach } from "../../photoMarkup/attach";
import { drawAvatar, heart, Mood, star } from "./drawAvatar";
import { openMyAvatar } from "./Editor";
import { Avatar } from "./options";
import { getMine } from "./store";

interface Sticker {
    id: string;
    label: string;
    text: string;
    mood: Mood;
    waving?: boolean;
    sleeping?: boolean;
    color: string;
}

export const STICKERS: Sticker[] = [
    { id: "hi", label: "Hi", text: "hi!", mood: "happy", waving: true, color: "#2f8dff" },
    { id: "love", label: "Love", text: "love it", mood: "love", color: "#f0447c" },
    { id: "lol", label: "Laughing", text: "hahaha", mood: "happy", color: "#ff9f0a" },
    { id: "yay", label: "Yay", text: "YAY", mood: "party", color: "#a05bff" },
    { id: "sad", label: "Sad", text: "nooo", mood: "sad", color: "#4a7ba6" },
    { id: "night", label: "Good night", text: "good night", mood: "sleepy", color: "#5e5ce6" },
    { id: "brb", label: "Be right back", text: "brb", mood: "normal", waving: true, color: "#17b5a6" },
    { id: "gg", label: "Good game", text: "GG", mood: "party", color: "#30b65a" }
];

const SIZE = 320;

export function drawSticker(canvas: HTMLCanvasElement, avatar: Avatar, sticker: Sticker) {
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d")!;
    if (sticker.mood === "love") [[60, 80, 22], [262, 70, 28], [276, 150, 16], [48, 156, 15]].forEach(([x, y, s]) => heart(ctx, x, y, s, "#ff375f"));
    if (sticker.mood === "party") for (let i = 0; i < 26; i++) {
        ctx.save();
        ctx.translate((i * 83) % SIZE, 12 + (i * 47) % 170);
        ctx.rotate(i);
        ctx.fillStyle = ["#ff375f", "#ffd60a", "#30d158", "#0a84ff", "#bf5af2"][i % 5];
        ctx.fillRect(-6, -3, 12, 6);
        ctx.restore();
    }
    if (sticker.id === "hi") [[58, 70, 14], [270, 110, 11]].forEach(([x, y, s]) => star(ctx, x, y, s, "#ffd23d"));
    if (sticker.mood === "sleepy") {
        ctx.fillStyle = "#8d8bf0";
        ctx.font = '800 34px "Segoe UI", sans-serif';
        ctx.fillText("z", 236, 92);
        ctx.font = '800 46px "Segoe UI", sans-serif';
        ctx.fillText("Z", 258, 60);
    }

    // A white edge, like a real sticker
    const layer = document.createElement("canvas");
    layer.width = layer.height = SIZE;
    const l = layer.getContext("2d")!;
    l.translate(SIZE / 2, 270);
    l.scale(2.3, 2.3);
    drawAvatar(l, avatar, { time: 1, waving: sticker.waving, mood: sticker.mood });
    const white = document.createElement("canvas");
    white.width = white.height = SIZE;
    const w = white.getContext("2d")!;
    w.drawImage(layer, 0, 0);
    w.globalCompositeOperation = "source-in";
    w.fillStyle = "#ffffff";
    w.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2;
        ctx.drawImage(white, Math.cos(a) * 6, Math.sin(a) * 6);
    }
    ctx.drawImage(layer, 0, 0);

    ctx.font = '900 46px "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const fit = Math.min(1, 290 / ctx.measureText(sticker.text).width);
    ctx.translate(SIZE / 2, 282);
    ctx.rotate(-0.05);
    ctx.scale(fit, fit);
    ctx.lineWidth = 14;
    ctx.strokeStyle = "#ffffff";
    ctx.strokeText(sticker.text, 0, 0);
    ctx.fillStyle = sticker.color;
    ctx.fillText(sticker.text, 0, 0);
}

function Thumb({ avatar, sticker, onPick }: { avatar: Avatar; sticker: Sticker; onPick(canvas: HTMLCanvasElement): void; }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        if (canvas.current) drawSticker(canvas.current, avatar, sticker);
    }, []);
    return <button type="button" aria-label={sticker.label} title={sticker.label} onClick={() => canvas.current && onPick(canvas.current)}><canvas ref={canvas} aria-hidden /></button>;
}

export function openStickers() {
    const channelId = SelectedChannelStore.getChannelId();
    const avatar = getMine();
    if (!avatar) return openMyAvatar();
    if (!channelId) return showToast({ text: "Open a chat first", variant: "critical" });
    openSheet("Stickers", "Pick one to put it in the chat box. It isn't sent until you press Enter.", close => (
        <>
            <div className="vc-ava-stickers">
                {STICKERS.map(s => <Thumb key={s.id} avatar={avatar} sticker={s} onPick={canvas => {
                    close();
                    canvas.toBlob(blob => blob && attach(new File([blob], `${s.id}.png`, { type: "image/png" }), channelId), "image/png");
                }} />)}
            </div>
            <div className="vc-sheet-row vc-sheet-end"><SheetButton onClick={() => {
                close();
                openMyAvatar();
            }}>Change avatar</SheetButton></div>
        </>
    ));
}
