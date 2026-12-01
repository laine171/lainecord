/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getGlows, getPreset, PRESETS } from "@api/GlassThemes/presets";
import { isPluginEnabled } from "@api/PluginManager";
import { Settings, useSettings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { FluxDispatcher, MediaEngineStore, StreamerModeStore, useEffect, useRef, useStateFromStores } from "@webpack/common";
import type { ReactNode } from "react";

import { openFocus } from "../focusModes";
import { getActive, MODES, settings as focusSettings } from "../focusModes/modes";
import { togglePrivacyMode } from "../privacyMode/control";
import { usePrivacy } from "../privacyMode/state";
import { PRESET_MINUTES, startSleepTimer, stopSleepTimer } from "../sleepTimer/timer";
import { AudioActions, useSelfAudio } from "./Call";
import { DeafIcon, EyeOffIcon, HeadphonesIcon, ICONS, LockIcon, MicIcon, MicOffIcon, MoonIcon, NextIcon, PauseIcon, PlayIcon, ShieldIcon, SpeakerIcon } from "./icons";
import { Countdown, fromSlider, IconButton, Shell, toSlider, VolumeSlider } from "./parts";
import { SpotifyStore, type Track } from "./SpotifyStore";
import { Activity, updateIsland, useIsland } from "./store";

const StatusSetting = getUserSettingLazy<string>("status", "status")!;

const close = () => updateIsland(s => s.controlCenter = false);

function Tile({ label, name, active, color, onClick, children }: { label: string; name: string; active?: boolean; color?: string; onClick(): void; children: ReactNode; }) {
    return (
        <button type="button" className="vc-island-cc-tile" aria-label={name} title={name} aria-pressed={active} style={active && color ? { background: color } : undefined} onClick={onClick}>
            {children}
            <span>{label}</span>
        </button>
    );
}

function ThemeSwatches() {
    const theme = useSettings(["glassTheme.*"]).glassTheme;
    const selected = theme.enabled ? getPreset(theme.preset) : null;

    return (
        <div className="vc-island-cc-themes" role="group" aria-label="Themes">
            {Object.entries(PRESETS).map(([id, p]) => (
                <button
                    key={id}
                    type="button"
                    aria-label={p.name}
                    title={p.name}
                    aria-pressed={p === selected}
                    style={{ background: `${getGlows(p)}, ${p.dark}` }}
                    onClick={() => {
                        Settings.glassTheme.preset = id;
                        Settings.glassTheme.enabled = true;
                    }}
                />
            ))}
        </div>
    );
}

function FocusTile() {
    const status = StatusSetting.useSetting();
    focusSettings.use(["active"]);
    const focus = isPluginEnabled("FocusModes");
    const mode = focus ? getActive() : null;
    return focus
        ? <Tile label={mode ? MODES[mode.id].name : "Focus"} name="Focus" active={!!mode} color="#5e5ce6" onClick={() => {
            close();
            openFocus();
        }}><MoonIcon /></Tile>
        : <Tile label="Focus" name="Do Not Disturb" active={status === "dnd"} color="#5e5ce6" onClick={() => StatusSetting.updateSetting(status === "dnd" ? "online" : "dnd")}><MoonIcon /></Tile>;
}

function SleepRow() {
    const endsAt = useIsland().activities.get("sleep")?.endsAt;
    return (
        <div className="vc-island-cc-row">
            <span className="vc-island-icon"><MoonIcon size={16} /></span>
            <span className="vc-island-titles"><strong>Sleep timer</strong></span>
            {endsAt
                ? <>
                    <Countdown endsAt={endsAt} />
                    <button type="button" className="vc-island-cc-action" onClick={stopSleepTimer}>Stop</button>
                </>
                : PRESET_MINUTES.map(m => (
                    <button key={m} type="button" className="vc-island-cc-chip" aria-label={`${m} minutes`} onClick={() => startSleepTimer(m)}>{m < 60 ? `${m}m` : `${m / 60}h`}</button>
                ))}
        </div>
    );
}

export function ControlCenter({ position, music, activity }: { position: string; music: { track: Track; isPlaying: boolean; } | null; activity: Activity | null; }) {
    const ref = useRef<HTMLDivElement>(null);
    const privacy = usePrivacy();
    const [selfMute, selfDeaf] = useSelfAudio();
    const streamerMode = useStateFromStores([StreamerModeStore], () => StreamerModeStore.enabled);
    const inputVolume = useStateFromStores([MediaEngineStore], () => MediaEngineStore.getInputVolume());
    const outputVolume = useStateFromStores([MediaEngineStore], () => MediaEngineStore.getOutputVolume());
    const ActivityIcon = activity && ICONS[activity.icon];

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        // The panel itself, so that no button looks selected when opening
        ref.current?.focus({ preventScroll: true });

        const onPointerDown = (e: PointerEvent) => {
            if (!(e.target as Element).closest?.(".vc-island")) close();
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            close();
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown, true);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown, true);
            previous?.focus?.({ preventScroll: true });
        };
    }, []);

    return (
        <Shell expanded={true} position={position} role="dialog" aria-label="Control Center">
            <div className="vc-island-panel vc-island-cc" ref={ref} tabIndex={-1}>
                <div className="vc-island-cc-grid">
                    <Tile label="Mic" name={selfMute ? "Unmute" : "Mute"} active={selfMute} color="#d93a30" onClick={() => AudioActions.toggleSelfMute()}>
                        {selfMute ? <MicOffIcon /> : <MicIcon />}
                    </Tile>
                    <Tile label="Sound" name={selfDeaf ? "Undeafen" : "Deafen"} active={selfDeaf} color="#d93a30" onClick={() => AudioActions.toggleSelfDeaf()}>
                        {selfDeaf ? <DeafIcon /> : <HeadphonesIcon />}
                    </Tile>
                    <FocusTile />
                    <Tile label="Streamer" name="Streamer mode" active={streamerMode} color="#7a4fd6" onClick={() => FluxDispatcher.dispatch({ type: "STREAMER_MODE_UPDATE", key: "enabled", value: !streamerMode })}>
                        <EyeOffIcon />
                    </Tile>
                    <Tile label="Privacy" name="Privacy Mode" active={privacy} color="#2f7d4f" onClick={() => togglePrivacyMode()}>
                        <ShieldIcon />
                    </Tile>
                    <Tile
                        label="Lock"
                        name="Lock screen"
                        onClick={() => updateIsland(s => {
                            s.controlCenter = false;
                            s.locked = true;
                        })}
                    >
                        <LockIcon />
                    </Tile>
                </div>

                <VolumeSlider label="Microphone volume" icon={<MicIcon size={16} />} value={inputVolume} max={100} onChange={v => AudioActions.setInputVolume(v)} />
                <VolumeSlider label="Output volume" icon={<SpeakerIcon size={16} />} value={toSlider(outputVolume)} max={200} onChange={v => AudioActions.setOutputVolume(fromSlider(v))} />

                {music && (
                    <div className="vc-island-cc-row">
                        {music.track.album?.image?.url && <img className="vc-island-art" src={music.track.album.image.url} alt="" width={40} height={40} />}
                        <span className="vc-island-titles">
                            <strong>{music.track.name}</strong>
                            <small>{music.track.artists.map(a => a.name).join(", ")}</small>
                        </span>
                        <IconButton label={music.isPlaying ? "Pause" : "Play"} onClick={() => SpotifyStore.setPlaying(!music.isPlaying)}>
                            {music.isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
                        </IconButton>
                        <IconButton label="Next" onClick={() => SpotifyStore.next()}><NextIcon size={18} /></IconButton>
                    </div>
                )}

                {activity && ActivityIcon && activity.id !== "sleep" && (
                    <div className="vc-island-cc-row">
                        <span className="vc-island-icon"><ActivityIcon size={16} /></span>
                        <span className="vc-island-titles"><strong>{activity.title}</strong></span>
                        {activity.endsAt && <Countdown endsAt={activity.endsAt} />}
                        {activity.action && <button type="button" className="vc-island-cc-action" onClick={activity.action.run}>{activity.action.label}</button>}
                    </div>
                )}

                {isPluginEnabled("SleepTimer") && <SleepRow />}

                <ThemeSwatches />
            </div>
        </Shell>
    );
}
