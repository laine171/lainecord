/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { addServerListElement, removeServerListElement, ServerListRenderPosition } from "@api/ServerList";
import { definePluginSettings } from "@api/Settings";
import { closeSheet, openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelRouter, ChannelStore, GuildStore, showToast, useEffect, useState } from "@webpack/common";

import { matchesShortcut } from "../privacyMode/shortcut";
import { canSeeChannel, onPrivacyChange, usePrivacy } from "../privacyMode/state";
import { Avatar, getName } from "../voiceIsland/parts";
import { canReply, sendReply } from "../voiceIsland/reply";
import { clearAll, Entry, getGroups, getUnseen, markSeen, push, removeChannel, removeMessage, useNotifications } from "./store";

const logger = new Logger("NotificationCenter");
let isOpen = false;
let removePrivacyListener: (() => void) | undefined;

const settings = definePluginSettings({
    showButton: {
        type: OptionType.BOOLEAN,
        description: "Show a button above the server list",
        default: true
    },
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut, like Alt+N",
        default: "Alt+N"
    }
});

function ago(at: number) {
    const minutes = Math.floor((Date.now() - at) / 60_000);
    if (minutes < 1) return "now";
    if (minutes < 60) return `${minutes}m`;
    return minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`;
}

function getTitle(channelId: string, entry: Entry) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return entry.title;
    const guild = channel.guild_id ? GuildStore.getGuild(channel.guild_id)?.name : null;
    if (guild) return `#${channel.name}, ${guild}`;
    return channel.name || (channel.type === 1 ? getName(entry.authorId) : "Group");
}

function Group({ channelId, entries, close }: { channelId: string; entries: Entry[]; close(): void; }) {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const [latest] = entries;
    const shown = open ? entries.slice(0, 8) : entries.slice(0, 1);

    async function reply() {
        const content = text.trim();
        if (!content) return;
        setText("");
        try {
            await sendReply(channelId, content);
            removeChannel(channelId);
        } catch (e) {
            logger.error("Failed to send a reply", e);
            setText(content);
            showToast({ text: "Your reply wasn't sent", variant: "critical" });
        }
    }

    return (
        <section className="vc-nc-group" data-stacked={entries.length > 1 && !open}>
            <header>
                <b>{getTitle(channelId, latest)}</b>
                <small>{ago(latest.at)}</small>
                {entries.length > 1 && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Less" : `${entries.length} messages`}</button>}
                <button type="button" aria-label="Clear" onClick={() => removeChannel(channelId)}>✕</button>
            </header>
            {shown.map(e => (
                <button key={e.id} type="button" className="vc-nc-entry" onClick={() => {
                    close();
                    ChannelRouter.transitionToChannel(channelId);
                }}>
                    <Avatar userId={e.authorId} size={34} />
                    <span><b>{getName(e.authorId, ChannelStore.getChannel(channelId)?.guild_id)}</b><span>{e.text}</span></span>
                </button>
            ))}
            {canReply(channelId) && (
                <input
                    aria-label="Reply"
                    placeholder="Reply"
                    maxLength={2000}
                    value={text}
                    onChange={e => setText(e.currentTarget.value)}
                    onKeyDown={e => e.key === "Enter" && !e.nativeEvent.isComposing && reply()}
                />
            )}
        </section>
    );
}

export function Center({ close }: { close(): void; }) {
    useNotifications();
    usePrivacy();
    useEffect(() => {
        isOpen = true;
        markSeen();
        return () => {
            isOpen = false;
            markSeen();
        };
    }, []);
    const groups = getGroups();
    return (
        <>
            <header className="vc-nc-top">
                <h2>Notifications</h2>
                {groups.length > 0 && <SheetButton className="vc-sheet-button vc-sheet-small" onClick={clearAll}>Clear all</SheetButton>}
                <button type="button" className="vc-sheet-close" aria-label="Close" onClick={close}>✕</button>
            </header>
            <div className="vc-nc-list">
                {!groups.length && <p>Nothing new.</p>}
                {groups.map(([channelId, entries]) => <Group key={channelId} channelId={channelId} entries={entries} close={close} />)}
            </div>
        </>
    );
}

export function toggle() {
    if (isOpen) return closeSheet();
    openSheet("Notifications", undefined, close => <Center close={close} />, "vc-nc");
}

function ServerListButton() {
    const { showButton } = settings.use(["showButton"]);
    useNotifications();
    usePrivacy();
    const count = getUnseen();
    if (!showButton) return null;
    return (
        <button type="button" className="vc-spot-launch vc-nc-launch" aria-label={count ? `Notifications, ${count} new` : "Notifications"} title="Notifications" onClick={toggle}>
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />
            </svg>
            {count > 0 && <span>{count > 99 ? "99+" : count}</span>}
        </button>
    );
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggle();
}

export default definePlugin({
    name: "NotificationCenter",
    description: "Everything that notified you in one place, grouped by conversation, with replies. Press Alt+N. Nothing is saved",
    tags: ["Notifications", "Utility"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["ServerListAPI"],
    enabledByDefault: true,
    settings,

    flux: {
        RPC_NOTIFICATION_CREATE({ channelId, message, title, body }: { channelId: string; message?: any; title?: string; body?: string; }) {
            if (!message?.id || !message.author?.id || !canSeeChannel(channelId)) return;
            push({ id: message.id, channelId, authorId: message.author.id, title: String(title ?? ""), text: String(body || "Sent a message").slice(0, 400), at: Date.now() });
        },
        CHANNEL_SELECT({ channelId }: { channelId?: string; }) {
            if (channelId) removeChannel(channelId);
        },
        MESSAGE_DELETE: ({ id }: { id: string; }) => removeMessage(id),
        LOGOUT: clearAll
    },

    start() {
        document.addEventListener("keydown", onKeyDown, true);
        addServerListElement(ServerListRenderPosition.Above, ServerListButton);
        removePrivacyListener = onPrivacyChange(() => isOpen && closeSheet());
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
        removeServerListElement(ServerListRenderPosition.Above, ServerListButton);
        removePrivacyListener?.();
        if (isOpen) closeSheet();
        clearAll();
    }
});
