/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { closeSheet, openSheet } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { Menu, useEffect, UserStore } from "@webpack/common";

import { matchesShortcut } from "../privacyMode/shortcut";
import { canSeeUser } from "../privacyMode/state";
import { onReconnect, startAuto, stopAuto } from "./avatar/auto";
import { openBooth } from "./avatar/booth";
import { openAvatarFor, openMyAvatar } from "./avatar/Editor";
import { openSendAvatar } from "./avatar/SendSheet";
import { isPrivateChannel, readKnown, shareFlux } from "./avatar/share";
import { openStickers } from "./avatar/stickers";
import { settings } from "./avatar/store";
import { emote, findEmote } from "./emotes";
import { recordMessage } from "./flames";
import { Lobby } from "./Lobby";
import { openMyRoom } from "./room/RoomSheet";
import { openUnlocks } from "./UnlocksSheet";

const logger = new Logger("Lobby");
let isOpen = false;

function Full({ close }: { close(): void; }) {
    useEffect(() => {
        isOpen = true;
        return () => void (isOpen = false);
    }, []);
    return (
        <>
            <Lobby full onLeave={close} />
            <button type="button" className="vc-sheet-close vc-lobby-close" aria-label="Close" onClick={close}>✕</button>
        </>
    );
}

export function toggleLobby() {
    if (isOpen) return closeSheet();
    openSheet("Lobby", undefined, close => <Full close={close} />, "vc-lobby-sheet");
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggleLobby();
}

export default definePlugin({
    name: "Lobby",
    description: "Your friends as a little world, with avatars you make yourself. They sit at campfires while in calls, play at the arcade, dance at the stage and nap while away. On the home page, or big with Alt+L",
    tags: ["Friends", "Fun"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    contextMenus: {
        "user-context"(children, { user }: { user?: { id: string; bot?: boolean; }; }) {
            if (!user || user.bot || !canSeeUser(user.id)) return;
            const me = user.id === UserStore.getCurrentUser()?.id;
            if (!me && settings.store.people[user.id]?.own) return;
            children.push(
                <Menu.MenuGroup key="vc-ava">
                    <Menu.MenuItem id="vc-ava-open" label={me ? "My avatar" : "Make an avatar"} action={() => me ? openMyAvatar() : openAvatarFor(user.id)} />
                </Menu.MenuGroup>
            );
        },
        "channel-attach"(children) {
            children.push(<Menu.MenuItem key="vc-stickers" id="vc-stickers" label="Avatar sticker" action={openStickers} />);
        }
    },

    commands: [
        {
            name: "lobby",
            description: "See where your friends are",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute: () => toggleLobby()
        },
        {
            name: "avatar",
            description: "Make your avatar",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute: () => openMyAvatar()
        },
        {
            name: "shareavatar",
            description: "Send your avatar to friends",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute: () => openSendAvatar()
        },
        {
            name: "room",
            description: "Decorate your room",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute: () => openMyRoom()
        },
        {
            name: "unlocks",
            description: "See what you can earn",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute: () => openUnlocks()
        },
        {
            name: "booth",
            description: "Take a picture with the avatars of your friends",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute: () => openBooth()
        },
        {
            name: "stickers",
            description: "Send a sticker of your avatar",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute: () => openStickers()
        }
    ],

    flux: {
        ...shareFlux,
        CONNECTION_OPEN: onReconnect,
        MESSAGE_CREATE(event: { message: any; channelId: string; optimistic?: boolean; }) {
            shareFlux.MESSAGE_CREATE(event);
            const { message, channelId, optimistic } = event;
            const friend = optimistic ? null : isPrivateChannel(channelId);
            if (!friend || !message?.author) return;
            const mine = message.author.id === UserStore.getCurrentUser()?.id;
            if (!mine && message.author.id !== friend) return;
            recordMessage(friend, mine ? "sent" : "got");
            const name = mine ? null : findEmote(message.content);
            if (name) emote(friend, name);
        }
    },

    start() {
        try {
            readKnown();
        } catch (e) {
            logger.error("Failed to look for avatars", e);
        }
        startAuto();
        document.addEventListener("keydown", onKeyDown, true);
    },

    stop() {
        stopAuto();
        document.removeEventListener("keydown", onKeyDown, true);
        if (isOpen) closeSheet();
    }
});
