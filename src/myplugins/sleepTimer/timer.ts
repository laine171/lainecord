/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import { OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { SelectedChannelStore } from "@webpack/common";

import * as spotify from "../spotifyPanel/api";
import { SpotifyStore } from "../voiceIsland/SpotifyStore";
import { removeActivity, setActivity, showMoment } from "../voiceIsland/store";

const VoiceActions = findByPropsLazy("selectVoiceChannel", "selectPrivateChannel");
const logger = new Logger("SleepTimer");

export const PRESET_MINUTES = [15, 30, 60, 120];
export const MAX_MINUTES = 720;
/** If it is this late, the PC was asleep. Whoever is back by now doesn't want to be thrown out of a call */
const TOO_LATE = 60_000;

export const settings = definePluginSettings({
    pauseMusic: {
        type: OptionType.BOOLEAN,
        description: "Pause Spotify when the time is up",
        default: true
    },
    leaveCall: {
        type: OptionType.BOOLEAN,
        description: "Leave the call when the time is up",
        default: true
    }
});

let timer: ReturnType<typeof setTimeout> | undefined;
let endsAt = 0;

export const isSleepTimerRunning = () => timer !== undefined;
export const getSleepTimerEnd = () => endsAt;

export function stopSleepTimer() {
    clearTimeout(timer);
    timer = undefined;
    removeActivity("sleep");
}

async function finish() {
    const late = Date.now() - endsAt > TOO_LATE;
    stopSleepTimer();
    if (late) return;

    showMoment("moon", "Good night");
    if (settings.store.leaveCall && SelectedChannelStore.getVoiceChannelId()) VoiceActions.selectVoiceChannel(null);
    try {
        if (settings.store.pauseMusic && SpotifyStore.isPlaying) await spotify.setPlaying(false);
    } catch (e) {
        logger.error("Failed to pause Spotify", e);
    }
}

export function startSleepTimer(minutes: number) {
    stopSleepTimer();
    endsAt = Date.now() + minutes * 60_000;
    setActivity({ id: "sleep", icon: "moon", title: "Sleep timer", endsAt, action: { label: "Stop", run: stopSleepTimer } });
    timer = setTimeout(finish, minutes * 60_000);
}
