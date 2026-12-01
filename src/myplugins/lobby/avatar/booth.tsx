/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet, SheetButton } from "@components/GlassSheet";
import { RelationshipStore, SelectedChannelStore, useEffect, useRef, useState } from "@webpack/common";

import { attach } from "../../photoMarkup/attach";
import { canSeeUser } from "../../privacyMode/state";
import { getName } from "../../voiceIsland/parts";
import { drawAvatar, drawPet, heart, Pose, star } from "./drawAvatar";
import { openMyAvatar } from "./Editor";
import { Avatar } from "./options";
import { getAvatar, getMine, settings } from "./store";

const W = 960, H = 640;
const MAX_FRIENDS = 5;

export const SCENES = ["Sunset", "Night", "Beach", "Party", "Forest", "Studio"];
export const POSES: [label: string, pose: Partial<Pose>][] = [
    ["Wave", { waving: true, mood: "happy" }],
    ["Party", { mood: "party" }],
    ["Love", { mood: "love" }],
    ["Sit", { sitting: true, mood: "happy" }],
    ["Cool", { mood: "normal" }]
];

type Ctx = CanvasRenderingContext2D;

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function sky(ctx: Ctx, ...colors: string[]) {
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
}

function scene(ctx: Ctx, kind: number) {
    if (kind === 0) {
        sky(ctx, "#3a1d5e", "#b5446e", "#ff9a5a", "#ffd98a");
        oval(ctx, W / 2, 420, 110, 110, "#fff0c2");
        oval(ctx, 200, 520, 420, 150, "#5a2a55");
        oval(ctx, 800, 530, 440, 150, "#46204a");
        ctx.fillStyle = "#33163a";
        ctx.fillRect(0, 520, W, 120);
    } else if (kind === 1) {
        sky(ctx, "#080a24", "#1c1f52", "#3a3180");
        for (let i = 0; i < 90; i++) oval(ctx, (i * 173) % W, (i * 97) % 420, 1 + i % 3 * 0.6, 1 + i % 3 * 0.6, "rgb(255 255 255 / 0.85)");
        oval(ctx, 770, 130, 56, 56, "#fff3c4");
        oval(ctx, 748, 118, 52, 52, "#1a1d4c");
        ctx.fillStyle = "#14153a";
        ctx.fillRect(0, 500, W, 140);
    } else if (kind === 2) {
        sky(ctx, "#4ab8f5", "#a8e1ff", "#e2f7ff");
        oval(ctx, 160, 110, 52, 52, "#ffe27a");
        ctx.fillStyle = "#1fa3c9";
        ctx.fillRect(0, 360, W, 120);
        for (let i = 0; i < 5; i++) oval(ctx, 100 + i * 200, 384 + i % 2 * 26, 80, 5, "rgb(255 255 255 / 0.5)");
        oval(ctx, W / 2, 620, 760, 170, "#f3dca6");
    } else if (kind === 3) {
        sky(ctx, "#2a0f4a", "#7a1f7a", "#f0447c");
        for (let i = 0; i < 70; i++) {
            ctx.save();
            ctx.translate((i * 137) % W, (i * 89) % 470);
            ctx.rotate(i);
            ctx.fillStyle = ["#ffd60a", "#30d158", "#0a84ff", "#ff9ec2", "#ffffff"][i % 5];
            ctx.fillRect(-8, -4, 16, 8);
            ctx.restore();
        }
        for (let i = 0; i < 6; i++) oval(ctx, 80 + i * 165, 90 + i % 2 * 46, 34, 43, ["#ff5c8f", "#ffd23d", "#4aa8ff"][i % 3]);
        ctx.fillStyle = "#3a1040";
        ctx.fillRect(0, 520, W, 120);
    } else if (kind === 4) {
        sky(ctx, "#8fd6ff", "#d7f4ff", "#eafbe4");
        for (let i = 0; i < 11; i++) {
            const x = i * 98 - 10, h = 170 + i * 53 % 90;
            ctx.fillStyle = "#6b4a35";
            ctx.fillRect(x - 8, 460 - h * 0.3, 16, 90);
            oval(ctx, x, 430 - h * 0.5, 66, h * 0.5, i % 2 ? "#3f9a5f" : "#358a53");
        }
        ctx.fillStyle = "#5cb56a";
        ctx.fillRect(0, 500, W, 140);
    } else {
        sky(ctx, "#f7e9f4", "#e6d7f5");
        oval(ctx, W / 2, 330, 330, 290, "rgb(255 255 255 / 0.65)");
        ctx.fillStyle = "#d9c6ea";
        ctx.fillRect(0, 540, W, 100);
    }
}

export function drawPhoto(canvas: HTMLCanvasElement, avatars: { avatar: Avatar; pose: number; }[], sceneId: number, text: string, time = 1) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    scene(ctx, sceneId);
    const n = avatars.length;
    const scale = n <= 2 ? 3.6 : n <= 4 ? 3 : 2.5;
    const gap = Math.min(220, (W - 160) / Math.max(1, n));
    avatars.forEach(({ avatar, pose }, i) => {
        const x = W / 2 + (i - (n - 1) / 2) * gap, y = 590 - (n > 3 && i % 2 ? 22 : 0);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        oval(ctx, 0, 1, 22, 6, "rgb(0 0 0 / 0.25)");
        if (avatar.pet) {
            ctx.save();
            ctx.translate(gap / scale * 0.42, 3);
            ctx.scale(0.85, 0.85);
            drawPet(ctx, avatar.pet, time + i);
            ctx.restore();
        }
        drawAvatar(ctx, avatar, { time: time + i * 0.4, facing: i > (n - 1) / 2 ? -1 : 1, ...POSES[pose][1] });
        ctx.restore();
    });
    if (avatars.some(a => POSES[a.pose][1].mood === "love")) [[120, 150, 26], [830, 190, 32], [480, 90, 22]].forEach(([x, y, s]) => heart(ctx, x, y, s, "#ff5c8f"));
    if (avatars.some(a => POSES[a.pose][1].mood === "party")) [[90, 230, 20], [870, 110, 24], [300, 80, 16]].forEach(([x, y, s]) => star(ctx, x, y, s, "#ffd23d"));
    if (text.trim()) {
        ctx.font = '800 54px "Segoe UI Variable", "Segoe UI", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const fit = Math.min(1, (W - 100) / ctx.measureText(text).width);
        ctx.save();
        ctx.translate(W / 2, 74);
        ctx.scale(fit, fit);
        ctx.lineJoin = "round";
        ctx.lineWidth = 14;
        ctx.strokeStyle = "rgb(0 0 0 / 0.5)";
        ctx.strokeText(text, 0, 0);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, 0, 0);
        ctx.restore();
    }
}

function Booth({ close }: { close(): void; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const [friends, setFriends] = useState<string[]>([]);
    const [poses, setPoses] = useState<Record<string, number>>({});
    const [sceneId, setScene] = useState(0);
    const [text, setText] = useState("");
    const channelId = SelectedChannelStore.getChannelId();
    const known = RelationshipStore.getFriendIDs().filter(id => canSeeUser(id) && Object.hasOwn(settings.store.people, id) && getAvatar(id, false));
    const ids = ["me", ...friends];
    const people = ids.map(id => ({ avatar: id === "me" ? getMine()! : getAvatar(id, false)!, pose: poses[id] ?? 0 })).filter(p => p.avatar);

    useEffect(() => {
        if (ref.current) drawPhoto(ref.current, people, sceneId, text);
    });

    return (
        <>
            <canvas ref={ref} className="vc-booth" role="img" aria-label="Your picture" />
            <div className="vc-focus-chips" role="group" aria-label="Background"><span>Place</span>{SCENES.map((s, i) => <button key={s} type="button" aria-pressed={sceneId === i} onClick={() => setScene(i)}>{s}</button>)}</div>
            <div className="vc-focus-chips" role="group" aria-label="Friends">
                <span>Friends</span>
                {!known.length && <small>Friends show up here once they have an avatar.</small>}
                {known.slice(0, 24).map(id => <button key={id} type="button" aria-pressed={friends.includes(id)} disabled={!friends.includes(id) && friends.length >= MAX_FRIENDS} onClick={() => setFriends(friends.includes(id) ? friends.filter(f => f !== id) : [...friends, id])}>{getName(id)}</button>)}
            </div>
            {ids.map(id => (
                <div key={id} className="vc-focus-chips" role="group" aria-label={`Pose of ${id === "me" ? "you" : getName(id)}`}>
                    <span>{id === "me" ? "You" : getName(id)}</span>
                    {POSES.map(([label], i) => <button key={label} type="button" aria-pressed={(poses[id] ?? 0) === i} onClick={() => setPoses({ ...poses, [id]: i })}>{label}</button>)}
                </div>
            ))}
            <input className="vc-sheet-input" aria-label="Text" placeholder="Text" maxLength={40} value={text} onChange={e => setText(e.currentTarget.value)} />
            <div className="vc-sheet-row vc-sheet-end">
                {channelId
                    ? <SheetButton primary onClick={() => ref.current?.toBlob(blob => {
                        close();
                        if (blob) attach(new File([blob], "photo.png", { type: "image/png" }), channelId);
                    }, "image/png")}>Put in chat box</SheetButton>
                    : <span>Open a chat to send it</span>}
            </div>
        </>
    );
}

export function openBooth() {
    if (!getMine()) return openMyAvatar();
    openSheet("Photo booth", undefined, close => <Booth close={close} />, undefined, "vc-room-sheet");
}
