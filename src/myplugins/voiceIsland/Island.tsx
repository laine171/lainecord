/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isPluginEnabled } from "@api/PluginManager";
import { sendMessage } from "@utils/discord";
import { useTimer } from "@utils/react";
import type { Channel, FluxStore } from "@vencord/discord-types";
import { findByCodeLazy, findStoreLazy } from "@webpack";
import { ApplicationStreamingStore, ChannelRouter, ChannelStore, SelectedChannelStore, useEffect, useState, useStateFromStores } from "@webpack/common";

import { canSeeChannel, usePrivacy } from "../privacyMode/state";
import { togglePanel } from "../spotifyPanel/settings";
import { ActiveCall, IncomingCall } from "./Call";
import { ControlCenter } from "./ControlCenter";
import { CloseIcon, ExpandIcon, ICONS, NextSolid, PauseSolid, PlaySolid, PrevSolid, SendIcon, SlidersIcon } from "./icons";
import { LockScreen } from "./LockScreen";
import { Avatar, Countdown, Expandable, formatTime, IconButton, Shell, Waveform } from "./parts";
import { SpotifyStore } from "./SpotifyStore";
import { Activity, Banner, dismissBanner, updateIsland, useIsland } from "./store";

const IncomingCallStore: FluxStore & { getIncomingCalls(): { channel: Channel; }[]; } = findStoreLazy("IncomingCallStore");
const stopStream: (streamKey: string) => void = findByCodeLazy('type:"STREAM_STOP"');

const PAUSED_FOR = 30_000;
const BANNER_FOR = 6000;

export interface IslandProps {
    position: string;
    joinToasts: boolean;
    music: boolean;
    alwaysShow: boolean;
    lockAfter: number;
}

const openControlCenter = () => updateIsland(s => s.controlCenter = true);

function useMusic(enabled: boolean) {
    const track = useStateFromStores([SpotifyStore], () => SpotifyStore.track);
    const isPlaying = useStateFromStores([SpotifyStore], () => SpotifyStore.isPlaying);
    const [visible, setVisible] = useState(false);

    // Keep paused music around for a bit so it can be resumed
    useEffect(() => {
        if (isPlaying) return setVisible(true);
        const timeout = setTimeout(() => setVisible(false), PAUSED_FOR);
        return () => clearTimeout(timeout);
    }, [isPlaying]);

    return enabled && track && visible ? { track, isPlaying } : null;
}

type Music = NonNullable<ReturnType<typeof useMusic>>;

function useStreamActivity(): Activity | null {
    const key = useStateFromStores([ApplicationStreamingStore], () => {
        const s = ApplicationStreamingStore.getCurrentUserActiveStream();
        if (!s) return null;
        return s.guildId ? `guild:${s.guildId}:${s.channelId}:${s.ownerId}` : `call:${s.channelId}:${s.ownerId}`;
    });
    return key ? { id: "stream", icon: "screen", title: "Sharing your screen", action: { label: "Stop", run: () => stopStream(key) } } : null;
}

function MusicProgress({ duration }: { duration: number; }) {
    useTimer({});
    const position = Math.min(SpotifyStore.position, duration);
    return (
        <div className="vc-island-music-progress">
            <span className="vc-island-progress"><i style={{ width: `${duration ? position / duration * 100 : 0}%` }} /></span>
            <span>{formatTime(position)}</span>
            <span>-{formatTime(duration - position)}</span>
        </div>
    );
}

function MusicIsland({ music: { track, isPlaying }, position }: { music: Music; position: string; }) {
    const art = track.album?.image?.url;

    return (
        <Expandable
            label={`Playing ${track.name}`}
            position={position}
            pill={
                <>
                    {art && <img className="vc-island-art" src={art} alt="" width={18} height={18} />}
                    <span className="vc-island-name">{track.name}</span>
                    <Waveform active={isPlaying} />
                </>
            }
            panel={
                <div className="vc-island-music">
                    {art && <img className="vc-island-music-glow" src={art} alt="" aria-hidden />}
                    <header className="vc-island-header">
                        {art && <img className="vc-island-art" src={art} alt="" width={56} height={56} />}
                        <span className="vc-island-titles">
                            <strong>{track.name}</strong>
                            <small>{track.artists.map(a => a.name).join(", ")}</small>
                        </span>
                        {isPluginEnabled("SpotifyPanel") && <IconButton label="Open player" onClick={togglePanel}><ExpandIcon size={18} /></IconButton>}
                        <IconButton label="Control Center" onClick={openControlCenter}><SlidersIcon size={18} /></IconButton>
                    </header>
                    <MusicProgress duration={track.duration} />
                    <div className="vc-island-music-controls">
                        <IconButton label="Previous" onClick={() => SpotifyStore.prev()}><PrevSolid size={24} /></IconButton>
                        <IconButton label={isPlaying ? "Pause" : "Play"} size="big" onClick={() => SpotifyStore.setPlaying(!isPlaying)}>
                            {isPlaying ? <PauseSolid size={30} /> : <PlaySolid size={30} />}
                        </IconButton>
                        <IconButton label="Next" onClick={() => SpotifyStore.next()}><NextSolid size={24} /></IconButton>
                    </div>
                </div>
            }
        />
    );
}

function ActivityIsland({ activity, position }: { activity: Activity; position: string; }) {
    const Icon = ICONS[activity.icon];
    const detail = activity.endsAt
        ? <Countdown endsAt={activity.endsAt} />
        : activity.progress !== undefined && <span className="vc-island-time">{Math.round(activity.progress * 100)}%</span>;

    return (
        <Expandable
            label={activity.title}
            position={position}
            pill={
                <>
                    <span className="vc-island-icon"><Icon size={14} /></span>
                    <span className="vc-island-name">{activity.title}</span>
                    {detail}
                </>
            }
            panel={
                <>
                    <header className="vc-island-header">
                        <span className="vc-island-icon vc-island-icon-big"><Icon size={22} /></span>
                        <span className="vc-island-titles"><strong>{activity.title}</strong></span>
                        {detail}
                    </header>
                    {activity.progress !== undefined && <span className="vc-island-progress vc-island-progress-block"><i style={{ width: `${activity.progress * 100}%` }} /></span>}
                    {activity.action && (
                        <button type="button" className="vc-island-button vc-island-wide" data-variant="danger" onClick={activity.action.run}>{activity.action.label}</button>
                    )}
                </>
            }
        />
    );
}

function MessageBanner({ banner, more, position }: { banner: Banner; more: number; position: string; }) {
    const [reply, setReply] = useState("");
    const [held, setHeld] = useState(false);
    const dismiss = () => dismissBanner(banner.id);

    useEffect(() => {
        if (held || reply) return;
        const timeout = setTimeout(dismiss, BANNER_FOR);
        return () => clearTimeout(timeout);
    }, [held, !!reply]);

    return (
        <Shell
            expanded={true}
            position={position}
            role="status"
            onMouseEnter={() => setHeld(true)}
            onMouseLeave={() => setHeld(false)}
            onKeyDown={e => {
                if (e.key === "Escape") dismiss();
            }}
        >
            <div className="vc-island-banner">
                <div className="vc-island-header">
                    <button
                        type="button"
                        className="vc-island-banner-main"
                        onClick={() => {
                            ChannelRouter.transitionToChannel(banner.channelId);
                            dismiss();
                        }}
                    >
                        <Avatar userId={banner.authorId} size={38} />
                        <span className="vc-island-titles">
                            <strong>{banner.title}</strong>
                            <small>{banner.text}</small>
                        </span>
                    </button>
                    {more > 0 && <span className="vc-island-count">+{more}</span>}
                    <button type="button" className="vc-island-close" aria-label="Dismiss" onClick={dismiss}><CloseIcon size={14} /></button>
                </div>
                <form
                    className="vc-island-reply"
                    onSubmit={e => {
                        e.preventDefault();
                        const content = reply.trim();
                        if (!content) return;
                        sendMessage(banner.channelId, { content });
                        dismiss();
                    }}
                >
                    <input
                        value={reply}
                        placeholder="Reply"
                        aria-label={`Reply to ${banner.title}`}
                        maxLength={2000}
                        onChange={e => setReply(e.currentTarget.value)}
                        onKeyDown={e => e.key !== "Escape" && e.stopPropagation()}
                        onFocus={() => setHeld(true)}
                        onBlur={() => setHeld(false)}
                    />
                    <button type="submit" aria-label="Send reply" disabled={!reply.trim()}><SendIcon size={16} /></button>
                </form>
            </div>
        </Shell>
    );
}

function Clock() {
    useTimer({});
    return <span className="vc-island-name vc-island-clock">{new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>;
}

function Bubble({ activity, music, position }: { activity: Activity | null; music: Music | null; position: string; }) {
    const Icon = activity && ICONS[activity.icon];
    const label = activity?.title ?? music?.track.name;

    return (
        <span className="vc-island-bubble-anchor" data-position={position}>
            <button type="button" className="vc-island-bubble" aria-label={label} title={label} onClick={openControlCenter}>
                {Icon
                    ? <Icon size={14} />
                    : music?.track.album?.image?.url && <img className="vc-island-art" src={music.track.album.image.url} alt="" width={20} height={20} />}
            </button>
        </span>
    );
}

export function Island({ position, joinToasts, music: musicEnabled, alwaysShow, lockAfter }: IslandProps) {
    const island = useIsland();
    const privacy = usePrivacy();
    const channelId = useStateFromStores([SelectedChannelStore], () => SelectedChannelStore.getVoiceChannelId());
    const incomingId = useStateFromStores([IncomingCallStore], () => IncomingCallStore.getIncomingCalls().find(c => canSeeChannel(c.channel.id))?.channel.id);
    const incoming = incomingId && (!privacy || canSeeChannel(incomingId)) ? ChannelStore.getChannel(incomingId) : null;
    const music = useMusic(musicEnabled);
    const stream = useStreamActivity();
    const activity = stream ?? [...island.activities.values()].at(-1) ?? null;
    const banner = island.banners.at(-1);

    function renderMain() {
        if (incoming) return <IncomingCall key={incoming.id} channel={incoming} position={position} />;
        if (island.controlCenter) return <ControlCenter key="cc" position={position} music={music} activity={activity} />;
        if (banner && !island.busy) return <MessageBanner key={banner.id} banner={banner} more={island.banners.length - 1} position={position} />;

        if (island.moment && !island.busy) {
            const Icon = ICONS[island.moment.icon];
            return (
                <Shell key="moment" expanded={false} position={position} role="status">
                    <div className="vc-island-pill">
                        <span className="vc-island-icon"><Icon size={14} /></span>
                        <span className="vc-island-name">{island.moment.text}</span>
                    </div>
                </Shell>
            );
        }

        if (channelId) return <ActiveCall key={channelId} channelId={channelId} position={position} joinToasts={joinToasts} />;
        if (activity) return <ActivityIsland key={activity.id} activity={activity} position={position} />;
        if (music) return <MusicIsland key="music" music={music} position={position} />;
        if (alwaysShow) return <Expandable key="idle" label="Open Control Center" position={position} pill={<Clock />} panel={null} onPillClick={openControlCenter} />;
        return null;
    }

    const isPill = !incoming && !island.controlCenter && !banner && !island.busy && !island.moment;
    const showBubble = isPill && (channelId ? activity ?? music : activity && music);

    return (
        <>
            {renderMain()}
            {showBubble && <Bubble activity={channelId ? activity : null} music={music} position={position} />}
            <LockScreen lockAfter={lockAfter} />
        </>
    );
}
