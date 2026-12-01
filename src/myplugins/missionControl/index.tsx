/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import { closeSheet, openSheet } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelRouter, ChannelStore, GuildStore, IconUtils, MessageStore, ReadStateStore, showToast, TypingStore, useEffect, UserStore, useState, useStateFromStores } from "@webpack/common";

import { getTitle } from "../popoutChat/Chat";
import { matchesShortcut } from "../privacyMode/shortcut";
import { onPrivacyChange, usePrivacy } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { canReply, sendReply } from "../voiceIsland/reply";
import { Card, getCards, resetVisited, visit } from "./recent";

const logger = new Logger("MissionControl");
let isOpen = false;
let removePrivacyListener: (() => void) | undefined;

const settings = definePluginSettings({
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut, like Alt+M",
        default: "Alt+M"
    }
});

function getIcon(channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return undefined;
    const recipient = channel.getRecipientId?.();
    if (recipient) return UserStore.getUser(recipient)?.getAvatarURL(null, 64, false);
    const guild = channel.guild_id && GuildStore.getGuild(channel.guild_id);
    return guild && guild.icon ? IconUtils.getGuildIconURL({ id: guild.id, icon: guild.icon, size: 64 }) : undefined;
}

function plain(message: any) {
    const text = String(message.content ?? "").replace(/<@!?(\d+)>/g, (_, id) => `@${getName(id)}`).replace(/<a?(:\w+:)\d+>/g, "$1").replace(/<#\d+>/g, "#channel").trim();
    return text || (message.attachments?.length ? "Attachment" : "Message");
}

function Tile({ card, index, close }: { card: Card; index: number; close(): void; }) {
    const { channelId } = card;
    const [text, setText] = useState("");
    const typing = useStateFromStores([TypingStore], () => Object.keys(TypingStore.getTypingUsers(channelId) ?? {}).some(id => id !== UserStore.getCurrentUser()?.id));
    const me = UserStore.getCurrentUser()?.id;
    const channel = ChannelStore.getChannel(channelId);
    const guild = channel?.guild_id ? GuildStore.getGuild(channel.guild_id)?.name : null;
    const icon = getIcon(channelId);
    const title = getTitle(channelId);
    const open = () => {
        close();
        ChannelRouter.transitionToChannel(channelId);
    };

    return (
        <section className="vc-mc-tile" data-unread={card.unread} style={{ animationDelay: `${index * 30}ms` }}>
            <button type="button" className="vc-mc-open" aria-label={`Open ${title}${card.unread ? ", unread" : ""}`} onClick={open}>
                <span className="vc-mc-head">
                    {icon ? <img src={icon} alt="" /> : <i>{[...title][0]}</i>}
                    <span><b>{title}</b>{guild && <small>{guild}</small>}</span>
                    {index < 9 && <kbd>{index + 1}</kbd>}
                </span>
                <span className="vc-mc-chat">
                    {!card.messages.length && <em>{card.unread ? "New messages" : "Open it to see the chat"}</em>}
                    {card.messages.map(m => <span key={m.id} data-mine={m.author.id === me}>{channel?.type !== 1 && m.author.id !== me && <b>{getName(m.author.id, channel?.guild_id)} </b>}{plain(m)}</span>)}
                    {typing && <span className="vc-mc-typing"><i /><i /><i /></span>}
                </span>
            </button>
            {canReply(channelId) && (
                <input
                    aria-label={`Reply to ${title}`}
                    placeholder="Reply"
                    maxLength={2000}
                    value={text}
                    onChange={e => setText(e.currentTarget.value)}
                    onKeyDown={async e => {
                        if (e.key !== "Enter" || e.nativeEvent.isComposing || !text.trim()) return;
                        const content = text.trim();
                        setText("");
                        try {
                            await sendReply(channelId, content);
                        } catch (err) {
                            logger.error("Failed to send", err);
                            setText(content);
                            showToast({ text: "Your reply wasn't sent", variant: "critical" });
                        }
                    }}
                />
            )}
        </section>
    );
}

export function Mission({ close }: { close(): void; }) {
    usePrivacy();
    const key = useStateFromStores([MessageStore, ReadStateStore, ChannelStore], () => getCards().map(c => `${c.channelId}:${c.unread}:${c.messages.at(-1)?.id ?? ""}`).join());
    const cards = key ? getCards() : [];

    useEffect(() => {
        isOpen = true;
        return () => void (isOpen = false);
    }, []);
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.target as Element)?.matches?.("input, textarea") || e.ctrlKey || e.altKey || e.metaKey) return;
            const card = /^[1-9]$/.test(e.key) ? cards[Number(e.key) - 1] : undefined;
            if (!card) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            close();
            ChannelRouter.transitionToChannel(card.channelId);
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    });

    return (
        <div className="vc-mc-grid" onMouseDown={e => e.target === e.currentTarget && close()}>
            {!cards.length && <p>No other chats yet.</p>}
            {cards.map((c, i) => <Tile key={c.channelId} card={c} index={i} close={close} />)}
        </div>
    );
}

export function toggleMission() {
    if (isOpen) return closeSheet();
    openSheet("Mission Control", undefined, close => <Mission close={close} />, "vc-mc");
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggleMission();
}

export default definePlugin({
    name: "MissionControl",
    description: "All your recent chats side by side. Read along, reply or jump in. Press Alt+M, then a number",
    tags: ["Chat", "Shortcuts"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "mission-control",
        description: "See all your recent chats",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => toggleMission()
    }],

    flux: {
        CHANNEL_SELECT({ channelId }: { channelId?: string; }) {
            if (channelId) visit(channelId);
        },
        LOGOUT: resetVisited
    },

    start() {
        document.addEventListener("keydown", onKeyDown, true);
        removePrivacyListener = onPrivacyChange(() => isOpen && closeSheet());
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
        removePrivacyListener?.();
        if (isOpen) closeSheet();
        resetVisited();
    }
});
