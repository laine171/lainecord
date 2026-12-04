/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet } from "@components/GlassSheet";
import { classNameFactory } from "@utils/css";
import type { Message } from "@vencord/discord-types";
import { ChannelStore, MessageStore, useEffect, useLayoutEffect, useMemo, useRef, UserStore, useState } from "@webpack/common";

import { Attachments, Content, formatTime, getTitle, ReactionsRow, toDate } from "../popoutChat/Chat";
import { canSeeChannel, usePrivacy } from "../privacyMode/state";
import { Avatar, getName } from "../voiceIsland/parts";
import { getFrame, getLength, getNextMention, makeTimeline } from "./timeline";

const cl = classNameFactory("vc-pop-");
const SPEEDS = [1, 2, 5, 10];
const MAX = 300;

function isForMe(m: Message, me: string | undefined) {
    const any = m as any;
    return m.author.id !== me && (!!any.mentioned || (Array.isArray(any.mentions) && any.mentions.includes(me)));
}

function Player({ channelId, messages, close }: { channelId: string; messages: Message[]; close(): void; }) {
    usePrivacy();
    const me = UserStore.getCurrentUser()?.id;
    const guildId = ChannelStore.getChannel(channelId)?.guild_id;
    const steps = useMemo(() => makeTimeline(messages.map(m => ({ id: m.id, length: m.content?.length ?? 0, time: +toDate(m.timestamp), authorId: m.author.id, mentions: isForMe(m, me) }))), []);
    const length = getLength(steps);
    const [time, setTime] = useState(0);
    const [playing, setPlaying] = useState(true);
    const [speed, setSpeed] = useState(1);
    const list = useRef<HTMLDivElement>(null);
    const visible = canSeeChannel(channelId);

    useEffect(() => {
        if (!visible) close();
    }, [visible]);

    useEffect(() => {
        if (!playing) return;
        let id = 0, last = performance.now();
        const loop = (now: number) => {
            // The page only has to change about 30 times a second
            if (now - last < 32) {
                id = requestAnimationFrame(loop);
                return;
            }
            const passed = Math.min(200, now - last) * speed;
            last = now;
            setTime(t => Math.min(length, t + passed));
            id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(id);
    }, [playing, speed]);

    useEffect(() => {
        if (time >= length && playing) setPlaying(false);
    }, [time >= length]);

    const { shown, typing } = getFrame(steps, time);
    useLayoutEffect(() => {
        if (list.current) list.current.scrollTop = list.current.scrollHeight;
    }, [shown, typing]);

    const typingMessage = typing && messages.find(m => m.id === typing);
    const current = messages[Math.max(0, shown - 1)];
    const mention = getNextMention(steps, time);
    if (!visible) return null;

    return (
        <div className="vc-replay">
            <div ref={list} className={cl("list")}>
                {messages.slice(0, shown).map((m, i) => {
                    const mine = m.author.id === me;
                    const first = messages[i - 1]?.author.id !== m.author.id, last = messages[i + 1]?.author.id !== m.author.id || i === shown - 1;
                    return (
                        <div key={m.id} className={`${cl("message", { mine, first, last, media: !m.content && !!m.attachments?.length })} vc-replay-in`} data-mention={isForMe(m, me)}>
                            {!mine && <span className={cl("side")}>{first && <Avatar userId={m.author.id} guildId={guildId} size={34} />}</span>}
                            <div className={cl("column")}>
                                {first && <div className={cl("meta")}>{!mine && <b>{getName(m.author.id, guildId)}</b>}<time>{formatTime(toDate(m.timestamp))}</time></div>}
                                <div className={cl("bubble")}>
                                    <Content message={m} />
                                    <Attachments message={m} />
                                    {!m.content && !m.attachments?.length && <div className={cl("text")}><i>Something that only shows in Discord</i></div>}
                                </div>
                                <ReactionsRow message={m} />
                            </div>
                        </div>
                    );
                })}
                {typingMessage && (
                    <div className={cl("message", { mine: typingMessage.author.id === me, first: true, last: true })}>
                        {typingMessage.author.id !== me && <span className={cl("side")}><Avatar userId={typingMessage.author.id} guildId={guildId} size={34} /></span>}
                        <div className={cl("column")}><div className={cl("bubble", { typing: true })}><i /><i /><i /></div></div>
                    </div>
                )}
            </div>
            <div className="vc-replay-bar">
                <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={() => {
                    if (time >= length) setTime(0);
                    setPlaying(!playing);
                }}>{playing ? "❚❚" : "▶"}</button>
                <input type="range" aria-label="Where you are" min={0} max={Math.max(1, Math.round(length))} value={Math.round(time)} aria-valuetext={`Message ${shown} of ${messages.length}`} onChange={e => setTime(Number(e.currentTarget.value))} />
                <span>{shown}/{messages.length}</span>
                <button type="button" aria-label={`Speed ${speed}x`} onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}>{speed}x</button>
                <button type="button" disabled={mention === null} onClick={() => mention !== null && setTime(mention)}>Next @you</button>
            </div>
            {current && <small>{toDate(current.timestamp).toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}</small>}
        </div>
    );
}

/** Only what is loaded already. Nothing is requested from Discord */
export function openReplay(channelId: string, fromId?: string) {
    if (!canSeeChannel(channelId)) return;
    const all: Message[] = (MessageStore.getMessages(channelId) as any)?.toArray?.() ?? [];
    const start = fromId ? Math.max(0, all.findIndex(m => m.id === fromId)) : Math.max(0, all.length - 60);
    const messages = all.slice(start, start + MAX).filter(m => m.author && (m as any).state !== "SEND_FAILED");
    openSheet(`Replay: ${getTitle(channelId)}`, messages.length ? undefined : "Open the chat and scroll to where it should start", close => messages.length ? <Player channelId={channelId} messages={messages} close={close} /> : <p>There is nothing to replay yet.</p>, undefined, "vc-replay-sheet");
}
