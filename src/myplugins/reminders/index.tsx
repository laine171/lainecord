/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType } from "@api/Commands";
import type { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { showNotification } from "@api/Notifications";
import { isPluginEnabled } from "@api/PluginManager";
import { closeSheet, openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR, CLIENT_NAME } from "@shared/branding";
import definePlugin from "@utils/types";
import type { Message } from "@vencord/discord-types";
import { ChannelStore, Menu, NavigationRouter, showToast, useState } from "@webpack/common";

import { canSeeChannel, onPrivacyChange } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { pushBanner } from "../voiceIsland/store";
import { formatWhen, getPresets, MAX_REMINDERS, parseTime, Reminder, settings } from "./settings";

let timer: ReturnType<typeof setTimeout> | undefined;
let removePrivacyListener: (() => void) | undefined;

// Timers can't be longer than about 24 days, and the PC may sleep in between
const MAX_WAIT = 60_000;

function jump({ guildId, channelId, messageId }: Reminder) {
    NavigationRouter.transitionTo(`/channels/${guildId ?? "@me"}/${channelId}/${messageId}`);
}

function fire(reminder: Reminder) {
    const visible = canSeeChannel(reminder.channelId);
    if (visible && isPluginEnabled("Island")) {
        pushBanner({ id: reminder.id, channelId: reminder.channelId, authorId: reminder.authorId, title: "Reminder", text: reminder.text });
        if (document.hasFocus()) return;
    }
    showNotification({
        title: "Reminder",
        body: visible ? `${getName(reminder.authorId, reminder.guildId)}: ${reminder.text}` : "Something you wanted to come back to",
        permanent: true,
        noPersist: !visible,
        onClick: () => {
            if (canSeeChannel(reminder.channelId)) jump(reminder);
        }
    });
}

function check() {
    clearTimeout(timer);
    const { list } = settings.store;
    const now = Date.now();
    const due = list.filter(r => r.at <= now);
    if (due.length) {
        settings.store.list = list.filter(r => r.at > now);
        due.forEach(fire);
    }
    const next = Math.min(...settings.store.list.map(r => r.at));
    if (Number.isFinite(next)) timer = setTimeout(check, Math.min(MAX_WAIT, Math.max(250, next - now)));
}

function add(message: Message, at: number) {
    const { list } = settings.store;
    if (list.length >= MAX_REMINDERS) return showToast({ text: `You can have up to ${MAX_REMINDERS} reminders`, variant: "critical" });
    const channel = ChannelStore.getChannel(message.channel_id);
    settings.store.list = [...list, {
        id: `${message.id}-${at}`,
        channelId: message.channel_id,
        guildId: channel?.guild_id ?? null,
        messageId: message.id,
        authorId: message.author.id,
        text: message.content?.slice(0, 160) || "Sent an attachment",
        at
    }];
    check();
    showToast({ text: `Reminder set for ${formatWhen(at)}`, variant: "success" });
}

function Custom({ message, close }: { message: Message; close(): void; }) {
    const [text, setText] = useState("");
    const at = parseTime(text);
    return (
        <>
            <input data-autofocus className="vc-sheet-input" aria-label="When" placeholder="20m, 2h, 3d or 18:30" maxLength={20} value={text} onChange={e => setText(e.currentTarget.value)} onKeyDown={e => {
                if (e.key !== "Enter" || !at) return;
                add(message, at);
                close();
            }} />
            <div className="vc-sheet-row vc-sheet-end">
                <span style={{ flex: 1 }}>{at ? formatWhen(at) : text ? "I don't understand that time" : ""}</span>
                <SheetButton primary disabled={!at} onClick={() => {
                    add(message, at!);
                    close();
                }}>Remind me</SheetButton>
            </div>
        </>
    );
}

function List() {
    const { list } = settings.use(["list"]);
    const visible = list.filter(r => canSeeChannel(r.channelId)).sort((a, b) => a.at - b.at);
    if (!visible.length) return <p>No reminders. Right click a message and choose Remind me.</p>;
    return (
        <div className="vc-sheet-list">
            {visible.map(r => (
                <div key={r.id} className="vc-sheet-item">
                    <div>
                        <b>{formatWhen(r.at)}</b>
                        <span>{getName(r.authorId, r.guildId)}: {r.text}</span>
                    </div>
                    <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => {
                        closeSheet();
                        jump(r);
                    }}>Open</SheetButton>
                    <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => {
                        settings.store.list = settings.store.list.filter(o => o.id !== r.id);
                        check();
                    }}>Remove</SheetButton>
                </div>
            ))}
        </div>
    );
}

export const openList = () => openSheet("Reminders", `They appear while ${CLIENT_NAME} is open. Missed ones show up when you start it.`, () => <List />);

const messageMenu: NavContextMenuPatchCallback = (children, { message }: { message?: Message; }) => {
    if (!message?.id || (message as any).state === "SENDING") return;
    children.push(
        <Menu.MenuGroup key="vc-reminders">
            <Menu.MenuItem id="vc-remind" label="Remind me">
                {getPresets(new Date()).map(([label, at], i) => (
                    <Menu.MenuItem key={i} id={`vc-remind-${i}`} label={label} subtext={formatWhen(at)} action={() => add(message, at)} />
                ))}
                <Menu.MenuItem id="vc-remind-custom" label="Another time" action={() => openSheet("Remind me", undefined, close => <Custom message={message} close={close} />)} />
                <Menu.MenuSeparator />
                <Menu.MenuItem id="vc-remind-list" label="Show reminders" action={openList} />
            </Menu.MenuItem>
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "Reminders",
    description: "Right click a message to be reminded of it later. Type /reminders to see them all",
    tags: ["Chat", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    contextMenus: { message: messageMenu },

    commands: [{
        name: "reminders",
        description: "Show your reminders",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openList()
    }],

    flux: {
        // Names and channels are only known once Discord is connected
        CONNECTION_OPEN: () => void setTimeout(check, 3000)
    },

    start() {
        setTimeout(check, 3000);
        removePrivacyListener = onPrivacyChange(closeSheet);
    },

    stop() {
        clearTimeout(timer);
        removePrivacyListener?.();
    }
});
