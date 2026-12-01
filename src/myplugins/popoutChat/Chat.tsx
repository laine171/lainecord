/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChatWallpaper, getPicture } from "@api/ChatWallpapers";
import { getGlows, getPreset } from "@api/GlassThemes/presets";
import { isPluginEnabled } from "@api/PluginManager";
import { Settings } from "@api/Settings";
import { classNameFactory } from "@utils/css";
import { Logger } from "@utils/Logger";
import type { Message } from "@vencord/discord-types";
import { ChannelStore, MessageActions, MessageStore, Parser, PopoutActions, PopoutWindowStore, PresenceStore, TypingStore, useEffect, useLayoutEffect, useRef, UserStore, useState, useStateFromStores } from "@webpack/common";

import { getTarget, settings as wallpapers } from "../chatWallpapers/store";
import { canSeeChannel, usePrivacy } from "../privacyMode/state";
import { Avatar, getName } from "../voiceIsland/parts";
import { canReply, sendReply } from "../voiceIsland/reply";

const cl = classNameFactory("vc-pop-");
const logger = new Logger("PopoutChat");
const PAGE = 60;
/** Messages this close together belong to one group */
const GROUP_MS = 7 * 60_000;

export function getTitle(channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return "Chat";
    if (channel.name) return channel.guild_id ? `#${channel.name}` : channel.name;
    const recipient = channel.getRecipientId?.();
    return recipient ? getName(recipient) : "Group";
}

export const toDate = (value: any) => new Date(typeof value?.valueOf === "function" ? value.valueOf() : value);
export const formatTime = (date: Date) => date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function formatDay(date: Date) {
    const days = Math.round((new Date().setHours(12, 0, 0, 0) - new Date(date).setHours(12, 0, 0, 0)) / 86_400_000);
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    return date.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}

/** Discord only dresses up windows it makes itself, so this one gets the same classes as the main one */
function useSameLook(ref: React.RefObject<HTMLElement | null>, title: string) {
    useLayoutEffect(() => {
        const doc = ref.current?.ownerDocument;
        if (!doc || doc === document) return;
        const copy = () => {
            doc.documentElement.className = document.documentElement.className;
            doc.documentElement.style.cssText = document.documentElement.style.cssText;
        };
        copy();
        const observer = new MutationObserver(copy);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        const doc = ref.current?.ownerDocument;
        if (doc && doc !== document) doc.title = title;
    }, [title]);
}

function useWallpaper(channelId: string) {
    const { chats } = wallpapers.use(["chats"]);
    const [url, setUrl] = useState<string | null>(null);
    const target = getTarget(channelId);
    const wallpaper: ChatWallpaper | undefined = target && isPluginEnabled("ChatWallpapers") && !Settings.liteMode.enabled ? chats[target] : undefined;

    useEffect(() => {
        if (!target || !wallpaper || wallpaper.preset) return setUrl(null);
        let current = true, made: string | null = null;
        getPicture(target).then(blob => {
            if (current && blob) setUrl(made = URL.createObjectURL(blob));
        });
        return () => {
            current = false;
            if (made) URL.revokeObjectURL(made);
        };
    }, [target, wallpaper?.version]);

    if (!wallpaper) return undefined;
    const light = !!document.querySelector(".theme-light");
    const dim = Math.min(85, Math.max(0, Number(wallpaper.dim) || 0)) / 100;
    const cover = `rgb(${light ? "250 250 255" : "14 14 20"} / ${dim})`;
    const preset = wallpaper.preset ? getPreset(wallpaper.preset) : null;
    if (!preset && !url) return undefined;
    const picture = preset ? `${getGlows(preset)}, ${light ? preset.light : preset.dark}` : `url("${url}") center / cover`;
    return `linear-gradient(${cover}, ${cover}), ${picture}`;
}

export function Content({ message }: { message: Message; }) {
    if (!message.content) return null;
    try {
        return <div className={cl("text")}>{Parser.parse(message.content, true, { channelId: message.channel_id, messageId: message.id })}</div>;
    } catch {
        return <div className={cl("text")}>{message.content}</div>;
    }
}

const isSafeUrl = (url: unknown): url is string => typeof url === "string" && /^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\//.test(url);

export function Attachments({ message }: { message: Message; }) {
    return (
        <>
            {message.attachments?.map(a => {
                const url = a.proxy_url ?? a.url;
                if (!isSafeUrl(url)) return null;
                const open = () => VencordNative.native.openExternal(a.url);
                return a.content_type?.startsWith("image/") && !(a as any).spoiler && !a.filename.startsWith("SPOILER_")
                    ? <button key={a.id} type="button" className={cl("picture")} aria-label={`Open ${a.filename}`} onClick={open}><img src={url} alt="" loading="lazy" /></button>
                    : <button key={a.id} type="button" className={cl("file")} onClick={open}>{a.filename}</button>;
            })}
        </>
    );
}

function ReplyTo({ message, guildId }: { message: Message; guildId?: string | null; }) {
    const ref = message.messageReference;
    if (!ref?.message_id || (message as any).type !== 19) return null;
    const original = MessageStore.getMessage(ref.channel_id, ref.message_id);
    return <div className={cl("reply")}>{original ? <><b>{getName(original.author.id, guildId)}</b> {original.content?.slice(0, 120) || "Attachment"}</> : "An earlier message"}</div>;
}

export function ReactionsRow({ message }: { message: Message; }) {
    const list: any[] = (message as any).reactions ?? [];
    if (!list.length) return null;
    return (
        <div className={cl("reactions")}>
            {list.slice(0, 8).map((r, i) => (
                <span key={i} data-me={!!r.me}>
                    {r.emoji.id ? <img src={`https://cdn.discordapp.com/emojis/${String(r.emoji.id).replace(/\D/g, "")}.webp?size=32`} alt={r.emoji.name} /> : r.emoji.name}
                    {r.count > 1 && ` ${r.count}`}
                </span>
            ))}
        </div>
    );
}

const STATUS_WORDS: Record<string, string> = { online: "Online", idle: "Idle", dnd: "Do Not Disturb", streaming: "Streaming" };

export function PopoutChat({ channelId, windowKey }: { channelId: string; windowKey: string; }) {
    usePrivacy();
    const root = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const atEnd = useRef(true);
    const [text, setText] = useState("");
    const [error, setError] = useState("");
    const [shown, setShown] = useState(PAGE);
    const [loading, setLoading] = useState(false);
    const onTop = useStateFromStores([PopoutWindowStore], () => PopoutWindowStore.getIsAlwaysOnTop(windowKey));
    const title = useStateFromStores([ChannelStore, UserStore], () => getTitle(channelId));
    const all = useStateFromStores([MessageStore], () => MessageStore.getMessages(channelId));
    const loaded: Message[] = (all as any)?.toArray?.() ?? [];
    const messages = loaded.slice(-shown);
    const me = UserStore.getCurrentUser()?.id;
    const channel = ChannelStore.getChannel(channelId);
    const guildId = channel?.guild_id;
    const recipient = channel?.type === 1 ? channel.getRecipientId?.() : null;
    const status = useStateFromStores([PresenceStore], () => recipient ? PresenceStore.getStatus(recipient) : "");
    const typing = useStateFromStores([TypingStore], () => Object.keys(TypingStore.getTypingUsers(channelId) ?? {}).filter(id => id !== me).join(","));
    const visible = canSeeChannel(channelId);
    const wallpaper = useWallpaper(channelId);
    useSameLook(root, title);

    useEffect(() => {
        if (!visible || (MessageStore.getMessages(channelId) as any)?.ready) return;
        Promise.resolve(MessageActions.fetchMessages({ channelId, limit: 50 })).catch(e => logger.error("Failed to load messages", e));
    }, [channelId, visible]);

    const before = useRef<{ id: string | undefined; height: number; } | null>(null);
    useLayoutEffect(() => {
        const el = list.current;
        if (!el) return;
        if (atEnd.current) el.scrollTop = el.scrollHeight;
        // Earlier messages were added on top, so what was there stays in place
        else if (before.current && before.current.id !== messages[0]?.id) el.scrollTop += el.scrollHeight - before.current.height;
        before.current = { id: messages[0]?.id, height: el.scrollHeight };
    }, [messages.at(-1)?.id, messages[0]?.id, messages.length, typing]);

    async function loadEarlier() {
        if (loaded.length > shown) return setShown(shown + PAGE);
        if (!loaded.length || !(all as any)?.hasMoreBefore) return;
        setLoading(true);
        try {
            await MessageActions.fetchMessages({ channelId, before: loaded[0].id, limit: 50 });
            setShown(shown + PAGE);
        } catch (e) {
            logger.error("Failed to load earlier messages", e);
        }
        setLoading(false);
    }

    async function send() {
        const content = text.trim();
        if (!content) return;
        setText("");
        setError("");
        atEnd.current = true;
        try {
            await sendReply(channelId, content);
        } catch (e) {
            logger.error("Failed to send", e);
            setText(content);
            setError("Your message wasn't sent.");
        }
    }

    const typingIds = visible ? typing.split(",").filter(Boolean) : [];
    const hasMore = loaded.length > shown || (loaded.length > 0 && !!(all as any)?.hasMoreBefore);
    const { glassTheme } = Settings;

    return (
        <div ref={root} className={cl("window", { lights: glassTheme.enabled && glassTheme.trafficLights, plain: !glassTheme.enabled || !glassTheme.glass })}>
            <header className={cl("header")}>
                {recipient && visible && <span className={cl("face")}><Avatar userId={recipient} size={30} /><i data-status={status} /></span>}
                <div>
                    <b>{title}</b>
                    {recipient && visible && STATUS_WORDS[status] && <small>{STATUS_WORDS[status]}</small>}
                </div>
                <button type="button" className={cl("pin")} aria-pressed={onTop} title="Keep on top" aria-label="Keep on top" onClick={() => PopoutActions.setAlwaysOnTop(windowKey, !onTop)}>
                    <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 4h6l-1 6 4 4H6l4-4zM12 14v6" /></svg>
                </button>
                <button type="button" className={cl("close")} title="Close" aria-label="Close" onClick={() => PopoutActions.close(windowKey)}>
                    <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
            </header>
            <main className={cl("panel")} style={wallpaper ? { background: wallpaper } : undefined}>
                <div ref={list} className={cl("list")} onScroll={e => {
                    const el = e.currentTarget;
                    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
                }}>
                    {!visible && <p>This chat is hidden while Privacy Mode is on.</p>}
                    {visible && hasMore && <button type="button" className={cl("earlier")} disabled={loading} onClick={() => {
                        atEnd.current = false;
                        loadEarlier();
                    }}>{loading ? "Loading" : "Earlier messages"}</button>}
                    {visible && !messages.length && <p>No messages yet.</p>}
                    {visible && messages.map((m, i) => {
                        const prev = messages[i - 1], next = messages[i + 1];
                        const date = toDate(m.timestamp);
                        const newDay = !prev || toDate(prev.timestamp).toDateString() !== date.toDateString();
                        const joins = (a: Message | undefined, b: Message | undefined) => !!a && !!b && a.author.id === b.author.id && Math.abs(+toDate(a.timestamp) - +toDate(b.timestamp)) < GROUP_MS && toDate(a.timestamp).toDateString() === toDate(b.timestamp).toDateString();
                        const mine = m.author.id === me;
                        const first = !joins(prev, m), last = !joins(m, next);
                        const failed = (m as any).state === "SEND_FAILED";
                        const media = !m.content && !!m.attachments?.length;
                        return (
                            <div key={m.id}>
                                {newDay && <div className={cl("day")}><span>{formatDay(date)}</span></div>}
                                <div className={cl("message", { mine, first, last, failed, media })}>
                                    {!mine && <span className={cl("side")}>{first && <Avatar userId={m.author.id} guildId={guildId} size={34} />}</span>}
                                    <div className={cl("column")}>
                                        {first && <div className={cl("meta")}>{!mine && <b>{getName(m.author.id, guildId)}</b>}<time>{formatTime(date)}</time></div>}
                                        <ReplyTo message={m} guildId={guildId} />
                                        <div className={cl("bubble")} title={formatTime(date)}>
                                            <Content message={m} />
                                            <Attachments message={m} />
                                            {!m.content && !m.attachments?.length && <div className={cl("text")}><i>{m.stickerItems?.length ? "Sticker" : "Message that only shows in Discord"}</i></div>}
                                            {(m as any).editedTimestamp && <small>edited</small>}
                                        </div>
                                        <ReactionsRow message={m} />
                                        {failed && <small className={cl("failed-note")}>Not sent</small>}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {typingIds.length > 0 && (
                        <div className={cl("message", { first: true, last: true })} role="status" aria-label={`${typingIds.map(id => getName(id, guildId)).join(", ")} typing`}>
                            <span className={cl("side")}><Avatar userId={typingIds[0]} guildId={guildId} size={34} /></span>
                            <div className={cl("column")}><div className={cl("bubble", { typing: true })}><i /><i /><i /></div></div>
                        </div>
                    )}
                </div>
                {error && <div className={cl("error")} role="alert">{error}</div>}
                {visible && canReply(channelId) && (
                    <form className={cl("form")} onSubmit={e => {
                        e.preventDefault();
                        send();
                    }}>
                        <input value={text} placeholder={`Message ${title}`} aria-label={`Message ${title}`} maxLength={2000} onChange={e => setText(e.currentTarget.value)} />
                        <button type="submit" aria-label="Send" disabled={!text.trim()}>
                            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 20V5M5 12l7-7 7 7" /></svg>
                        </button>
                    </form>
                )}
            </main>
        </div>
    );
}
