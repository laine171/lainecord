/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet, SheetButton } from "@components/GlassSheet";
import { copyWithToast, insertTextIntoChatInputBox } from "@utils/discord";
import { SelectedChannelStore, useEffect, useRef, useState } from "@webpack/common";

import { getName } from "../../voiceIsland/parts";
import { pasteCode } from "../paste";
import { isUnlocked, LOCKED_PARTS } from "../unlocks";
import { openAsk, setAuto } from "./auto";
import { drawAvatar, drawPet, Pose } from "./drawAvatar";
import { Avatar, decode, encode, PartId, PARTS, randomAvatar } from "./options";
import { openSendAvatar } from "./SendSheet";
import { getAvatar, getDefault, getMine, setMine, setPerson, settings } from "./store";

const TABS: [label: string, parts: PartId[]][] = [
    ["Face", ["skin", "eyes", "mouth", "extra"]],
    ["Hair", ["hair", "hairColor"]],
    ["Clothes", ["outfit", "outfitColor", "pants"]],
    ["Head", ["hat", "hatColor", "glasses"]],
    ["Pet", ["pet"]]
];

function paint(canvas: HTMLCanvasElement, avatar: Avatar, scale: number, y: number, pose: Pose, withPet: boolean) {
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, y);
    ctx.scale(scale, scale);
    if (withPet && avatar.pet) {
        ctx.save();
        ctx.translate(44, 0);
        drawPet(ctx, avatar.pet, pose.time);
        ctx.restore();
    }
    drawAvatar(ctx, avatar, pose);
}

function Preview({ avatar }: { avatar: Avatar; }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const current = useRef(avatar);
    current.current = avatar;
    useEffect(() => {
        let id = 0;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let last = 0;
        const loop = (now: number) => {
            const time = now / 1000;
            // 40 pictures a second, also on very fast screens
            if (now - last < 24) {
                id = requestAnimationFrame(loop);
                return;
            }
            last = now;
            if (canvas.current) paint(canvas.current, current.current, 4, 460, { time: still ? 1 : time, waving: !still && time % 5 < 1.6 }, true);
            if (!still) id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        const slow = still ? setInterval(() => loop(1000), 300) : undefined;
        return () => {
            cancelAnimationFrame(id);
            clearInterval(slow);
        };
    }, []);
    return <canvas ref={canvas} className="vc-ava-preview" width={440} height={500} role="img" aria-label="Your avatar" />;
}

function Option({ avatar, part, value, label, checked, locked, onPick }: { avatar: Avatar; part: PartId; value: number; label: string; checked: boolean; locked: string | null; onPick(): void; }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const key = encode({ ...avatar, [part]: value });
    useEffect(() => {
        if (!canvas.current) return;
        if (part === "pet") {
            const ctx = canvas.current.getContext("2d")!;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, 144, 144);
            ctx.translate(72, 108);
            ctx.scale(3, 3);
            drawPet(ctx, value, 0);
        } else if (part === "outfit") paint(canvas.current, { ...avatar, [part]: value }, 2.4, 138, { time: 1 }, false);
        else paint(canvas.current, { ...avatar, [part]: value }, 2, 198, { time: 1 }, false);
    }, [key]);
    return (
        <button type="button" role="radio" aria-checked={checked} aria-label={locked ? `${label}, locked: ${locked}` : label} title={locked ?? label} disabled={!!locked} onClick={onPick}>
            <canvas ref={canvas} width={144} height={144} aria-hidden />
            {locked && <span className="vc-lock">🔒</span>}
        </button>
    );
}

export function Editor({ start, whose, onSave, onRemove, close }: { start: Avatar; whose: "me" | string; onSave(avatar: Avatar): void; onRemove?(): void; close(): void; }) {
    const [avatar, setAvatar] = useState(start);
    const [tab, setTab] = useState(0);
    const me = whose === "me";
    const { auto } = settings.use(["auto"]);
    const openAskFromHere = () => {
        onSave(avatar);
        openAsk();
    };
    const code = encode(avatar);

    return (
        <div className="vc-ava">
            <div className="vc-ava-side">
                <Preview avatar={avatar} />
                <SheetButton onClick={() => setAvatar(randomAvatar())}>Surprise me</SheetButton>
                <SheetButton onClick={() => pasteCode(text => {
                    const pasted = decode(text);
                    if (pasted) setAvatar(pasted);
                    return !!pasted;
                })}>Paste code</SheetButton>
            </div>
            <div className="vc-ava-main">
                <div className="vc-ava-tabs" role="tablist">
                    {TABS.map(([label], i) => <button key={label} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}>{label}</button>)}
                </div>
                <div className="vc-ava-options">
                    {TABS[tab][1].map(id => {
                        const part = PARTS.find(p => p.id === id)!;
                        const pick = (value: number) => setAvatar({ ...avatar, [id]: value });
                        return (
                            <section key={id}>
                                <h3>{part.label}</h3>
                                {"colors" in part
                                    ? (
                                        <div className="vc-ava-colors" role="radiogroup" aria-label={part.label}>
                                            {part.colors.map((c, i) => <button key={c} type="button" role="radio" aria-checked={avatar[id] === i} aria-label={`${part.label} ${i + 1}`} style={{ background: c }} onClick={() => pick(i)} />)}
                                        </div>
                                    )
                                    : (
                                        <div className="vc-ava-grid" role="radiogroup" aria-label={part.label}>
                                            {part.names.map((name, i) => <Option key={name} avatar={avatar} part={id} value={i} label={name} checked={avatar[id] === i} locked={isUnlocked(LOCKED_PARTS[id]?.[i]) ? null : LOCKED_PARTS[id][i].how} onPick={() => pick(i)} />)}
                                        </div>
                                    )}
                            </section>
                        );
                    })}
                </div>
                {me && (
                    <button type="button" role="switch" aria-checked={auto} className="vc-ava-auto" onClick={() => auto ? setAuto(false) : openAskFromHere()}>
                        <span>
                            <b>Friends see it automatically</b>
                            <small>{auto ? "On. They need Lainecord too" : "Off. Nobody sees your avatar until you send it"}</small>
                        </span>
                        <i aria-hidden />
                    </button>
                )}
                <div className="vc-sheet-row vc-sheet-end">
                    {onRemove && <SheetButton onClick={() => {
                        onRemove();
                        close();
                    }}>Remove</SheetButton>}
                    {me && <SheetButton onClick={() => {
                        onSave(avatar);
                        copyWithToast(code, "Code copied");
                    }}>Copy code</SheetButton>}
                    {me && SelectedChannelStore.getChannelId() && <SheetButton onClick={() => {
                        onSave(avatar);
                        close();
                        // Nothing is sent until you press Enter
                        setTimeout(() => insertTextIntoChatInputBox(`My avatar: ${code} `), 60);
                    }}>Put in chat box</SheetButton>}
                    <SheetButton primary={!me} onClick={() => {
                        onSave(avatar);
                        close();
                    }}>Save</SheetButton>
                    {me && <SheetButton primary onClick={() => {
                        onSave(avatar);
                        openSendAvatar();
                    }}>Send to friends</SheetButton>}
                </div>
            </div>
        </div>
    );
}

export function openMyAvatar() {
    openSheet("Your avatar", undefined, close => (
        <Editor whose="me" start={getMine() ?? randomAvatar()} onSave={setMine} close={close} />
    ), undefined, "vc-ava-sheet");
}

export function openAvatarFor(id: string) {
    openSheet("Make an avatar", `For ${getName(id)}. Only you see it, until they make their own.`, close => (
        <Editor
            whose={id}
            start={getAvatar(id, false) ?? getDefault(id)}
            onSave={a => setPerson(id, encode(a), false)}
            onRemove={Object.hasOwn(settings.store.people, id) ? () => setPerson(id, null, false) : undefined}
            close={close}
        />
    ), undefined, "vc-ava-sheet");
}
