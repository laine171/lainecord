/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isPluginEnabled } from "@api/PluginManager";
import { useTimer } from "@utils/react";
import type { Channel, FluxStore } from "@vencord/discord-types";
import { findByPropsLazy, findStoreLazy } from "@webpack";
import { ChannelRouter, ChannelStore, GuildStore, MediaEngineStore, RTCConnectionStore, useEffect, useRef, UserStore, useState, useStateFromStores, VoiceStateStore } from "@webpack/common";

import { Face } from "../lobby/avatar/Face";
import { getAvatar, settings as lobbySettings } from "../lobby/avatar/store";
import { canSeeChannel, usePrivacy } from "../privacyMode/state";
import { openRoomCall } from "../roomCalls/RoomCall";
import { AcceptIcon, DeafIcon, HangUpIcon, HeadphonesIcon, MicIcon, MicOffIcon, OpenIcon, RoomIcon, SlidersIcon, SpeakerIcon } from "./icons";
import { Avatar, ControlButton, Expandable, formatTime, fromSlider, getName, IconButton, Shell, toSlider, VolumeSlider, Waveform } from "./parts";
import { updateIsland } from "./store";

const SpeakingStore: FluxStore & { isSpeaking(userId: string): boolean; } = findStoreLazy("SpeakingStore");
const VoiceActions = findByPropsLazy("selectVoiceChannel", "selectPrivateChannel");
const CallActions = findByPropsLazy("stopRinging", "ring");
export const AudioActions = findByPropsLazy("toggleSelfMute", "toggleSelfDeaf");

const MAX_TILES = 12;

interface Participant {
    id: string;
    muted: boolean;
    deafened: boolean;
}

function getChannelName(channel: Channel) {
    if (!canSeeChannel(channel.id)) return "In call";
    if (channel.name) return channel.name;
    const recipientId = channel.getRecipientId?.();
    return recipientId ? getName(recipientId) : "Group call";
}

export const useSelfAudio = () => useStateFromStores(
    [MediaEngineStore],
    () => [MediaEngineStore.isSelfMute(), MediaEngineStore.isSelfDeaf()],
    [],
    (a, b) => a[0] === b[0] && a[1] === b[1]
);

function Timer({ channelId }: { channelId: string; }) {
    const connectedAt = useStateFromStores([VoiceStateStore], () => VoiceStateStore.getVoiceStateForChannel(channelId)?.connectedAt);
    const elapsed = useTimer({ deps: [channelId] });
    return <span className="vc-island-time">{formatTime(connectedAt ? Date.now() - connectedAt * 1000 : elapsed)}</span>;
}

function useParticipants(channelId: string) {
    const key = useStateFromStores([VoiceStateStore], () =>
        Object.values(VoiceStateStore.getVoiceStatesForChannel(channelId) ?? {})
            .map(s => `${s.userId}:${+(s.selfMute || s.mute)}:${+(s.selfDeaf || s.deaf)}`)
            .join(",")
        , [channelId]);

    return key.split(",").filter(Boolean).map<Participant>(entry => {
        const [id, muted, deafened] = entry.split(":");
        return { id, muted: muted === "1", deafened: deafened === "1" };
    });
}

function useJoinToast(participants: Participant[], enabled: boolean) {
    const previous = useRef<string[]>(null);
    const [toast, setToast] = useState<{ userId: string; joined: boolean; } | null>(null);
    const ids = participants.map(p => p.id);

    useEffect(() => {
        const before = previous.current;
        previous.current = ids;
        // The list is empty for a moment while connecting
        if (!enabled || !before?.length || !ids.length) return;

        const me = UserStore.getCurrentUser()?.id;
        const joined = ids.find(id => id !== me && !before.includes(id));
        const left = before.find(id => id !== me && !ids.includes(id));
        if (joined) setToast({ userId: joined, joined: true });
        else if (left) setToast({ userId: left, joined: false });
    }, [ids.join(), enabled]);

    useEffect(() => {
        if (!toast) return;
        const timeout = setTimeout(() => setToast(null), 2500);
        return () => clearTimeout(timeout);
    }, [toast]);

    return toast;
}

function CallFace({ userId, guildId, speaking }: { userId: string; guildId?: string | null; speaking: boolean; }) {
    lobbySettings.use(["people", "mine", "inCalls"]);
    const me = userId === UserStore.getCurrentUser()?.id;
    return isPluginEnabled("Lobby") && lobbySettings.store.inCalls && getAvatar(userId, me)
        ? <Face userId={userId} me={me} size={46} speaking={speaking} />
        : <Avatar userId={userId} guildId={guildId} size={46} speaking={speaking} />;
}

function PersonVolume({ userId, guildId }: { userId: string; guildId?: string | null; }) {
    const volume = useStateFromStores([MediaEngineStore], () => MediaEngineStore.getLocalVolume(userId), [userId]);
    const muted = useStateFromStores([MediaEngineStore], () => MediaEngineStore.isLocalMute(userId), [userId]);
    const name = getName(userId, guildId);
    return (
        <div className="vc-island-person">
            <Avatar userId={userId} guildId={guildId} size={34} />
            <div>
                <span className="vc-island-person-name">
                    <span>{name}</span>
                    <small>{muted ? "Muted by you" : `${Math.round(toSlider(volume))}%`}</small>
                </span>
                <VolumeSlider label={`Volume of ${name}`} icon={null} value={toSlider(volume)} max={200} onChange={v => AudioActions.setLocalVolume(userId, fromSlider(v))} />
            </div>
            <IconButton label={muted ? `Unmute ${name} for you` : `Mute ${name} for you`} onClick={() => AudioActions.toggleLocalMute(userId)}>
                {muted ? <MicOffIcon size={18} /> : <SpeakerIcon size={18} />}
            </IconButton>
        </div>
    );
}

export function ActiveCall({ channelId, position, joinToasts }: { channelId: string; position: string; joinToasts: boolean; }) {
    const channel = useStateFromStores([ChannelStore], () => ChannelStore.getChannel(channelId), [channelId]);
    usePrivacy();
    const visible = canSeeChannel(channelId);
    const allParticipants = useParticipants(channelId);
    const participants = visible ? allParticipants : [];
    const toast = useJoinToast(participants, joinToasts);
    const speakingKey = useStateFromStores([SpeakingStore], () =>
        participants.filter(p => !p.muted && SpeakingStore.isSpeaking(p.id)).map(p => p.id).join(",")
        , [participants.map(p => `${p.id}${p.muted}`).join()]);
    const [showVolumes, setShowVolumes] = useState(false);
    const [selfMute, selfDeaf] = useSelfAudio();
    const connected = useStateFromStores([RTCConnectionStore], () => RTCConnectionStore.isConnected());
    const quality = useStateFromStores([RTCConnectionStore], () => RTCConnectionStore.getQuality());

    if (!channel) return null;

    const speaking = speakingKey.split(",").filter(Boolean);
    const guildId = channel.guild_id;
    const guildName = visible && guildId ? GuildStore.getGuild(guildId)?.name : null;
    const featured = speaking[0] ?? participants.find(p => p.id !== UserStore.getCurrentUser()?.id)?.id ?? participants[0]?.id;
    const others = participants.filter(p => p.id !== UserStore.getCurrentUser()?.id);
    const time = connected ? <Timer channelId={channelId} /> : <span className="vc-island-time">Connecting</span>;

    return (
        <Expandable
            label={`In call: ${getChannelName(channel)}`}
            position={position}
            pill={toast
                ? (
                    <>
                        <Avatar userId={toast.userId} guildId={guildId} size={18} />
                        <span className="vc-island-name">{getName(toast.userId, guildId)}</span>
                        <span className="vc-island-muted">{toast.joined ? "joined" : "left"}</span>
                    </>
                )
                : (
                    <>
                        {featured && <Avatar userId={featured} guildId={guildId} size={18} speaking={speaking.includes(featured)} />}
                        <span className="vc-island-name">{speaking.length ? getName(speaking[0], guildId) : getChannelName(channel)}</span>
                        {selfMute && <span className="vc-island-warn"><MicOffIcon size={13} /></span>}
                        {time}
                        <Waveform active={speaking.length > 0} />
                    </>
                )}
            panel={
                <>
                    <header className="vc-island-header">
                        <span className="vc-island-dot" data-quality={connected ? quality : "connecting"} />
                        <span className="vc-island-titles">
                            <strong>{getChannelName(channel)}</strong>
                            {guildName && <small>{guildName}</small>}
                        </span>
                        {time}
                    </header>

                    {showVolumes && <div className="vc-island-people">
                        {others.map(p => <PersonVolume key={p.id} userId={p.id} guildId={guildId} />)}
                        {!others.length && <p>Nobody else is here.</p>}
                    </div>}
                    {!showVolumes && <div className="vc-island-grid">
                        {participants.slice(0, MAX_TILES).map(p => (
                            <div key={p.id} className="vc-island-tile">
                                <CallFace userId={p.id} guildId={guildId} speaking={speaking.includes(p.id)} />
                                {(p.deafened || p.muted) && (
                                    <span className="vc-island-badge">{p.deafened ? <DeafIcon size={11} /> : <MicOffIcon size={11} />}</span>
                                )}
                                <span className="vc-island-tile-name">{getName(p.id, guildId)}</span>
                            </div>
                        ))}
                        {participants.length > MAX_TILES && (
                            <div className="vc-island-tile">
                                <span className="vc-island-avatar vc-island-more">+{participants.length - MAX_TILES}</span>
                            </div>
                        )}
                    </div>}

                    <div className="vc-island-controls">
                        <ControlButton label={selfMute ? "Unmute" : "Mute"} variant={selfMute ? "on" : undefined} pressed={selfMute} onClick={() => AudioActions.toggleSelfMute()}>
                            {selfMute ? <MicOffIcon /> : <MicIcon />}
                        </ControlButton>
                        <ControlButton label={selfDeaf ? "Undeafen" : "Deafen"} variant={selfDeaf ? "on" : undefined} pressed={selfDeaf} onClick={() => AudioActions.toggleSelfDeaf()}>
                            {selfDeaf ? <DeafIcon /> : <HeadphonesIcon />}
                        </ControlButton>
                        <ControlButton label="Volumes" pressed={showVolumes} onClick={() => setShowVolumes(!showVolumes)}>
                            <SpeakerIcon />
                        </ControlButton>
                        {isPluginEnabled("RoomCalls") && <ControlButton label="Room call" onClick={openRoomCall}>
                            <RoomIcon />
                        </ControlButton>}
                        <ControlButton label="Open call" onClick={() => ChannelRouter.transitionToChannel(channelId)}>
                            <OpenIcon />
                        </ControlButton>
                        <ControlButton label="Control Center" onClick={() => updateIsland(st => st.controlCenter = true)}>
                            <SlidersIcon />
                        </ControlButton>
                        <ControlButton label="Leave call" variant="danger" onClick={() => VoiceActions.selectVoiceChannel(null)}>
                            <HangUpIcon />
                        </ControlButton>
                    </div>
                </>
            }
        />
    );
}

export function IncomingCall({ channel, position }: { channel: Channel; position: string; }) {
    const callerId = channel.getRecipientId?.();

    return (
        <Shell expanded={true} position={position} role="alertdialog" aria-label={`Incoming call from ${getChannelName(channel)}`}>
            <div className="vc-island-row">
                {callerId && <span className="vc-island-ring"><Avatar userId={callerId} size={44} /></span>}
                <span className="vc-island-titles">
                    <small>Incoming call</small>
                    <strong>{getChannelName(channel)}</strong>
                </span>
                <ControlButton label="Decline" variant="danger" onClick={() => CallActions.stopRinging(channel.id)}>
                    <HangUpIcon />
                </ControlButton>
                <ControlButton
                    label="Accept"
                    variant="accept"
                    onClick={() => {
                        VoiceActions.selectVoiceChannel(channel.id);
                        ChannelRouter.transitionToChannel(channel.id);
                    }}
                >
                    <AcceptIcon />
                </ControlButton>
            </div>
        </Shell>
    );
}
