/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { classNameFactory } from "@utils/css";
import type { Channel } from "@vencord/discord-types";
import { ChannelRouter, ChannelStore, ContextMenuApi, IconUtils, Menu, PresenceStore, ReadStateStore, SelectedChannelStore, TypingStore, UserStore, useState, useStateFromStores } from "@webpack/common";

import { canSeeChannel, usePrivacy } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { movePin, setPinned, settings } from "./settings";

const cl = classNameFactory("vc-pins-");

const DM = 1;

function getChannelName(channel: Channel) {
    if (channel.type === DM) return getName(channel.recipients[0]);
    return channel.name || channel.recipients.map(id => getName(id)).join(", ");
}

function getIcon(channel: Channel) {
    if (channel.type === DM) return UserStore.getUser(channel.recipients[0])?.getAvatarURL(null, 128, false);
    return IconUtils.getChannelIconURL({ id: channel.id, icon: channel.icon, applicationId: undefined as any, size: 128 }) ?? UserStore.getUser(channel.recipients[0])?.getAvatarURL(null, 128, false);
}

function PinMenu({ id }: { id: string; }) {
    const { pins } = settings.store;
    return (
        <Menu.Menu navId="vc-pins-menu" onClose={ContextMenuApi.closeContextMenu} aria-label="Pinned chat">
            <Menu.MenuItem id="vc-pins-left" label="Move left" disabled={pins[0] === id} action={() => movePin(id, pins[pins.indexOf(id) - 1])} />
            <Menu.MenuItem id="vc-pins-right" label="Move right" disabled={pins.at(-1) === id} action={() => movePin(id, pins[pins.indexOf(id) + 1])} />
            <Menu.MenuSeparator />
            <Menu.MenuItem id="vc-pins-remove" label="Unpin" color="danger" action={() => setPinned(id, false)} />
        </Menu.Menu>
    );
}

function Pin({ channel, dragged, setDragged }: { channel: Channel; dragged: string | null; setDragged(id: string | null): void; }) {
    const { id } = channel;
    const userId = channel.type === DM ? channel.recipients[0] : null;
    const name = useStateFromStores([UserStore, ChannelStore], () => getChannelName(channel));
    const icon = useStateFromStores([UserStore, ChannelStore], () => getIcon(channel));
    const status = useStateFromStores([PresenceStore], () => userId ? PresenceStore.getStatus(userId) : "offline");
    const unread = useStateFromStores([ReadStateStore], () => ReadStateStore.getMentionCount(id) || (ReadStateStore.hasUnread(id) ? -1 : 0));
    const selected = useStateFromStores([SelectedChannelStore], () => SelectedChannelStore.getChannelId() === id);
    const typing = useStateFromStores([TypingStore], () => Object.keys(TypingStore.getTypingUsers(id) ?? {}).some(u => u !== UserStore.getCurrentUser()?.id));

    const label = [name, unread > 0 ? `${unread} unread` : unread ? "unread" : "", typing ? "typing" : ""].filter(Boolean).join(", ");

    return (
        <button
            type="button"
            className={cl("pin", { selected, dragged: dragged === id })}
            aria-label={label}
            aria-current={selected ? "page" : undefined}
            draggable
            onClick={() => ChannelRouter.transitionToChannel(id)}
            onContextMenu={e => ContextMenuApi.openContextMenu(e, () => <PinMenu id={id} />)}
            onDragStart={e => {
                e.dataTransfer.effectAllowed = "move";
                setDragged(id);
            }}
            onDragEnter={() => dragged && dragged !== id && movePin(dragged, id)}
            onDragOver={e => dragged && e.preventDefault()}
            onDrop={e => e.preventDefault()}
            onDragEnd={() => setDragged(null)}
        >
            <span className={cl("avatar")}>
                {icon ? <img src={icon} alt="" draggable={false} /> : <span className={cl("letter")}>{[...name][0]}</span>}
                {typing
                    ? <span className={cl("typing")}><i /><i /><i /></span>
                    : status !== "offline" && status !== "invisible" && <span className={cl("status")} data-status={status} />}
                {unread > 0 && <span className={cl("badge")}>{unread > 99 ? "99+" : unread}</span>}
                {unread < 0 && <span className={cl("badge", "dot")} />}
            </span>
            <span className={cl("name")}>{name}</span>
        </button>
    );
}

export function Pins() {
    const { pins } = settings.use(["pins"]);
    usePrivacy();
    const [dragged, setDragged] = useState<string | null>(null);
    // Conversations that were closed or left come back if they are opened again
    const channels = useStateFromStores([ChannelStore], () => pins.map(id => ChannelStore.getChannel(id)).filter(Boolean), [pins], (a, b) => a.length === b.length && a.every((c, i) => c === b[i]))
        .filter(c => canSeeChannel(c.id));

    if (!channels.length) return null;
    return (
        <div className={cl("row")} role="group" aria-label="Pinned chats">
            {channels.map(channel => <Pin key={channel.id} channel={channel} dragged={dragged} setDragged={setDragged} />)}
        </div>
    );
}
