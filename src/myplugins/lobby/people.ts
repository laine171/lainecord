/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChannelStore, GuildStore, PresenceStore, ReadStateStore, RelationshipStore, TypingStore, UserStore, VoiceStateStore } from "@webpack/common";

import { getUpcoming } from "../birthdays/settings";
import { canSeeChannel, canSeeUser } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { isAuto } from "./avatar/options";
import { getFlame } from "./flames";

export type Place = "fire" | "arcade" | "stage" | "nap" | "cabin" | "plaza";

export interface Person {
    id: string;
    name: string;
    avatar: string | undefined;
    status: string;
    place: Place;
    /** What they are doing, in words */
    doing: string;
    /** The call they are in */
    channelId: string | null;
    muted: boolean;
    unread: boolean;
    typing: boolean;
    /** Days in a row you wrote to each other */
    flame: number;
    birthday: boolean;
    me: boolean;
}

export interface Fire {
    channelId: string;
    name: string;
}

export const MAX_PEOPLE = 48;
export const MAX_FIRES = 4;

const PLAYING = 0, STREAMING = 1, LISTENING = 2, WATCHING = 3;

function describe(id: string, status: string): { place: Place; doing: string; } {
    const activities = (PresenceStore.getActivities(id) ?? []).filter(a => !isAuto(a));
    const find = (...types: number[]) => activities.find(a => types.includes(a.type));
    const game = find(PLAYING, STREAMING);
    if (game) return { place: "arcade", doing: game.type === STREAMING ? "Streaming" : `Playing ${game.name}` };
    if (status === "dnd") return { place: "cabin", doing: "Does not want to be disturbed" };
    const music = find(LISTENING);
    if (music) return { place: "stage", doing: music.details ? `Listening to ${music.details}` : `Listening to ${music.name}` };
    if (status === "idle") return { place: "nap", doing: "Away" };
    const video = find(WATCHING);
    return { place: "plaza", doing: video ? `Watching ${video.name}` : "Online" };
}

function getChannelTitle(channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return "Call";
    const guild = channel.guild_id ? GuildStore.getGuild(channel.guild_id)?.name : null;
    const name = channel.name || "Call";
    return guild ? `${name}, ${guild}` : name;
}

/** Calls you may not see don't count as calls */
function getCall(id: string) {
    const channelId = VoiceStateStore.getVoiceStateForUser(id)?.channelId;
    return channelId && canSeeChannel(channelId) && ChannelStore.getChannel(channelId) ? channelId : null;
}

/** Everyone who is here, and the calls they sit around */
export function getLobby() {
    const me = UserStore.getCurrentUser();
    const ids = RelationshipStore.getFriendIDs().filter(id => canSeeUser(id) && UserStore.getUser(id));
    if (me) ids.unshift(me.id);

    const birthdays = new Set(getUpcoming().filter(u => u.days === 0).map(u => u.id));
    let away = 0;
    const people: Person[] = [];
    for (const id of ids) {
        const isMe = id === me?.id;
        const status = isMe ? "online" : PresenceStore.getStatus(id);
        const channelId = getCall(id);
        if (!isMe && !channelId && (status === "offline" || status === "invisible" || status === "unknown")) {
            away++;
            continue;
        }
        const { place, doing } = describe(id, isMe ? PresenceStore.getStatus(id) : status);
        const dm = isMe ? null : ChannelStore.getDMFromUserId(id);
        const canDm = !!dm && canSeeChannel(dm);
        people.push({
            id,
            name: getName(id),
            avatar: UserStore.getUser(id)?.getAvatarURL(null, 64, false),
            status,
            place: channelId ? "fire" : place,
            doing: channelId ? `In ${getChannelTitle(channelId)}` : doing,
            channelId,
            muted: !!channelId && !!(VoiceStateStore.getVoiceStateForUser(id)?.selfMute || VoiceStateStore.getVoiceStateForUser(id)?.mute),
            unread: canDm && ReadStateStore.hasUnread(dm),
            typing: canDm && id in (TypingStore.getTypingUsers(dm) ?? {}),
            flame: isMe ? 0 : getFlame(id),
            birthday: birthdays.has(id),
            me: isMe
        });
    }

    // Who is doing something comes first if there are too many
    const rank = (p: Person) => p.me ? 0 : p.unread || p.typing ? 1 : p.channelId ? 2 : ["arcade", "stage"].includes(p.place) ? 3 : p.place === "plaza" ? 4 : 5;
    people.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
    const shown = people.slice(0, MAX_PEOPLE);

    const counts = new Map<string, number>();
    for (const p of shown) if (p.channelId) counts.set(p.channelId, (counts.get(p.channelId) ?? 0) + (p.me ? 100 : 1));
    const order = [...counts].sort((a, b) => b[1] - a[1]).map(([channelId]) => channelId).slice(0, MAX_FIRES);
    const fires: Fire[] = order.map(channelId => ({ channelId, name: getChannelTitle(channelId) }));
    // More calls than campfires
    for (const p of shown) if (p.channelId && !order.includes(p.channelId)) p.place = "plaza";

    return { people: shown, fires, away, more: people.length - shown.length };
}

export type LobbyData = ReturnType<typeof getLobby>;

/** Changes whenever something that can be seen does */
export const getKey = ({ people, fires, away, more }: LobbyData) =>
    JSON.stringify([people.map(p => [p.id, p.name, p.avatar, p.status, p.place, p.doing, p.channelId, p.muted, p.unread, p.typing, p.flame, p.birthday]), fires, away, more]);
