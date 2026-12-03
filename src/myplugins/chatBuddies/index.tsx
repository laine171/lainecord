/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { definePluginSettings, Settings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ReactDOM, useEffect, useRef, UserStore, useState } from "@webpack/common";

import { drawAvatar, Mood } from "../lobby/avatar/drawAvatar";
import { getAvatar, getDefault, getMine } from "../lobby/avatar/store";
import { getPicture } from "../lobby/draw";
import { findEmote } from "../lobby/emotes";
import { getVersion, usePrivacy } from "../privacyMode/state";
import { Buddy, getBuddies, getJump, isJumping, jump, setOwnTyping } from "./buddies";

const logger = new Logger("ChatBuddies");

const settings = definePluginSettings({
    where: {
        type: OptionType.SELECT,
        description: "Where they sit",
        options: [
            { label: "Everywhere", value: "all", default: true },
            { label: "Only in direct messages and groups", value: "private" }
        ]
    },
    most: {
        type: OptionType.SLIDER,
        description: "How many people at most, without you",
        markers: [1, 2, 3, 4, 5, 6],
        default: 4,
        stickToMarkers: true
    },
    me: {
        type: OptionType.BOOLEAN,
        description: "Sit there yourself as well",
        default: true
    }
});

export const SEAT = 50;
export const HEIGHT = 80;
const MOODS: Record<string, Mood> = { wave: "happy", heart: "love", laugh: "happy", party: "party", fire: "happy" };

function bubble(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
    ctx.fillStyle = "rgb(255 255 255 / 0.94)";
    ctx.beginPath();
    ctx.roundRect(x - 13, y - 8, 26, 15, 7.5);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
        ctx.fillStyle = `rgb(60 56 72 / ${0.4 + 0.6 * Math.abs(Math.sin(time * 4 - i * 0.7))})`;
        ctx.beginPath();
        ctx.arc(x - 7 + i * 7, y - 0.5, 2.1, 0, 7);
        ctx.fill();
    }
}

/** They stand behind the message box, so only their upper half can be seen */
export function drawBuddies(canvas: HTMLCanvasElement, buddies: Buddy[], time: number, now = Date.now()) {
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    buddies.forEach((b, i) => {
        const j = getJump(b.id, now);
        const avatar = b.me ? getMine() : getAvatar(b.id, false);
        const hop = j && j.progress < 1 ? Math.abs(Math.sin(j.progress * Math.PI * 2)) * 9 * (1 - j.progress * 0.5) : 0;
        ctx.save();
        ctx.translate(SEAT * i + SEAT / 2, HEIGHT + 17 - hop + (b.asleep && !b.typing ? 5 : 0));
        ctx.scale(0.74, 0.74);
        drawAvatar(
            ctx,
            avatar ?? getDefault(b.id),
            { time: time + i, talking: b.typing, waving: j?.emote === "wave", mood: j?.emote ? MOODS[j.emote] : b.asleep && !b.typing ? "sleepy" : "normal", facing: b.me ? -1 : 1 },
            avatar ? undefined : { image: getPicture(b.picture), letter: b.name.charAt(0).toUpperCase() }
        );
        ctx.restore();
        if (b.typing) bubble(ctx, SEAT * i + SEAT / 2 + 12, HEIGHT - 55, time);
        else if (b.asleep) {
            ctx.fillStyle = `rgb(255 255 255 / ${0.45 + 0.25 * Math.sin(time * 1.5 + i)})`;
            ctx.font = '700 12px "Segoe UI", sans-serif';
            ctx.fillText("z", SEAT * i + SEAT / 2 + 18, HEIGHT - 47);
        }
    });
}

function Row({ channelId }: { channelId: string; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const [count, setCount] = useState(0);
    const { most, me } = settings.use(["most", "me"]);
    usePrivacy();

    useEffect(() => {
        const still = matchMedia("(prefers-reduced-motion: reduce)");
        let timer: ReturnType<typeof setTimeout>;
        let key = "";
        const tick = () => {
            let wait = 250;
            try {
                const buddies = getBuddies(channelId, most, me);
                setCount(buddies.length);
                const canvas = ref.current;
                // Nobody watches them move while another window is in front
                const calm = still.matches || Settings.liteMode.enabled || !document.hasFocus();
                if (canvas && document.visibilityState === "visible" && buddies.length && canvas.width === buddies.length * SEAT * 2) {
                    const busy = !calm && (isJumping() || buddies.some(b => b.typing));
                    const next = calm ? JSON.stringify(buddies) : "";
                    // Standing still needs a lot less pictures than typing
                    if (!calm || next !== key) drawBuddies(canvas, buddies, calm ? 1 : performance.now() / 1000);
                    key = next;
                    if (busy) wait = 33;
                    else if (!calm) wait = 120;
                    else wait = 500;
                } else key = "";
            } catch (e) {
                logger.error("Failed to draw", e);
                wait = 5000;
            }
            timer = setTimeout(tick, wait);
        };
        tick();
        return () => clearTimeout(timer);
    }, [channelId, most, me, getVersion()]);

    return <canvas ref={ref} className="vc-buddies" hidden={!count} width={count * SEAT * 2} height={HEIGHT * 2} style={{ width: count * SEAT, height: HEIGHT }} aria-hidden />;
}

/** Finds the message box this button belongs to. They sit on top of it */
function Seats({ channelId }: { channelId: string; }) {
    const ref = useRef<HTMLSpanElement>(null);
    const [form, setForm] = useState<HTMLElement | null>(null);

    useEffect(() => {
        const box = ref.current?.closest<HTMLElement>('[class*="channelTextArea"]');
        const parent = box?.closest("form");
        if (!box || !parent) return;
        const before = parent.style.position;
        if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
        const place = () => {
            const a = box.getBoundingClientRect(), b = parent.getBoundingClientRect();
            parent.style.setProperty("--vc-buddies-bottom", `${Math.round(b.bottom - a.top)}px`);
            parent.style.setProperty("--vc-buddies-right", `${Math.round(b.right - a.right) + 20}px`);
        };
        const observer = new ResizeObserver(place);
        observer.observe(box);
        observer.observe(parent);
        place();
        setForm(parent);
        return () => {
            observer.disconnect();
            parent.style.position = before;
            parent.style.removeProperty("--vc-buddies-bottom");
            parent.style.removeProperty("--vc-buddies-right");
        };
    }, []);

    return (
        <>
            <span ref={ref} hidden />
            {form && ReactDOM.createPortal(<Row channelId={channelId} />, form)}
        </>
    );
}

function Icon({ height = 20, width = 20, className }: { height?: number | string; width?: number | string; className?: string; }) {
    return (
        <svg viewBox="0 0 24 24" width={width} height={height} className={className} fill="currentColor" aria-hidden>
            <circle cx="8" cy="9" r="4" />
            <circle cx="16" cy="9" r="4" />
            <path d="M2 20c0-4 3-6 6-6 1.600 0 3 .5 4 1.500 1-1 2.400-1.500 4-1.500 3 0 6 2 6 6z" />
        </svg>
    );
}

export default definePlugin({
    name: "ChatBuddies",
    description: "The avatars of people in a chat sit on top of the message box. They type when their person does, doze off when they are away and jump when they send something",
    tags: ["Chat", "Fun"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    chatBarButton: {
        icon: Icon,
        render({ channel, isMainChat }) {
            const { where } = settings.use(["where"]);
            if (!isMainChat || !channel || where === "private" && channel.type !== 1 && channel.type !== 3) return null;
            return <Seats key={channel.id} channelId={channel.id} />;
        }
    },

    flux: {
        MESSAGE_CREATE({ message, channelId, optimistic }: { message: any; channelId: string; optimistic?: boolean; }) {
            if (optimistic || !message?.author?.id) return;
            jump(message.author.id, findEmote(message.content));
            if (message.author.id === UserStore.getCurrentUser()?.id) setOwnTyping(null);
        },
        TYPING_START_LOCAL({ channelId }: { channelId: string; }) {
            setOwnTyping(channelId);
        },
        TYPING_STOP_LOCAL() {
            setOwnTyping(null);
        }
    }
});
