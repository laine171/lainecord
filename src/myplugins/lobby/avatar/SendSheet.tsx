/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet, SheetButton } from "@components/GlassSheet";
import { copyWithToast, sendMessage } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { ChannelStore, RelationshipStore, showToast, UserStore, useState } from "@webpack/common";

import { canSeeUser, usePrivacy } from "../../privacyMode/state";
import { getName } from "../../voiceIsland/parts";
import { encode } from "./options";
import { getMine, settings } from "./store";

const logger = new Logger("Lobby");
const MAX = 30;

/** Sends your code as a normal message. Only ever after a click, and to one person at a time */
export async function sendAvatar(channelId: string) {
    const mine = getMine();
    if (!mine) return false;
    try {
        await sendMessage(channelId, { content: `My avatar: ${encode(mine)}` });
        return true;
    } catch (e) {
        logger.error("Failed to send the avatar", e);
        showToast({ text: "Discord didn't send it. Try again in a moment", variant: "critical" });
        return false;
    }
}

function getFriends() {
    return (ChannelStore.getSortedPrivateChannels() as any[])
        .filter(c => c.type === 1)
        .map(c => ({ channelId: c.id as string, id: (c.getRecipientId?.() ?? c.recipients?.[0]) as string }))
        .filter(f => f.id && RelationshipStore.isFriend(f.id) && canSeeUser(f.id) && UserStore.getUser(f.id))
        .slice(0, MAX);
}

function Send() {
    usePrivacy();
    const { people } = settings.use(["people"]);
    const [state, setState] = useState<Record<string, "busy" | "sent">>({});
    const mine = getMine();
    if (!mine) return <p>Make and save your avatar first.</p>;
    const friends = getFriends();
    return (
        <>
            <p>They need Lainecord, and have to send you theirs as well. It is sent as a normal message.</p>
            <div className="vc-send-list">
                {friends.map(f => (
                    <div key={f.id} className="vc-send-row">
                        <img src={UserStore.getUser(f.id)?.getAvatarURL(null, 64, false)} alt="" />
                        <span>
                            <b>{getName(f.id)}</b>
                            <small>{Object.hasOwn(people, f.id) && people[f.id].own ? "You have theirs" : "You don't have theirs yet"}</small>
                        </span>
                        <SheetButton className="vc-sheet-button vc-sheet-small" disabled={!!state[f.id]} onClick={async () => {
                            setState(s => ({ ...s, [f.id]: "busy" }));
                            const ok = await sendAvatar(f.channelId);
                            setState(({ [f.id]: _, ...rest }) => ok ? { ...rest, [f.id]: "sent" } : rest);
                        }}>{state[f.id] === "sent" ? "Sent" : state[f.id] ? "Sending" : "Send"}</SheetButton>
                    </div>
                ))}
                {!friends.length && <p>Open a chat with a friend first.</p>}
            </div>
            <p>Or put the code in your About Me. Friends then get it when they open your profile.</p>
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton onClick={() => copyWithToast(encode(mine), "Code copied")}>Copy code</SheetButton>
            </div>
        </>
    );
}

export const openSendAvatar = () => openSheet("Send your avatar", undefined, () => <Send />);
