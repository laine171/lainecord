/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { MediaEngineStore, RTCConnectionStore, SelectedChannelStore, VoiceStateStore } from "@webpack/common";

import { openRoomCall } from "./RoomCall";
import { onCallChange, settings, stopSound } from "./sound";

const getStores = () => [SelectedChannelStore, VoiceStateStore, MediaEngineStore, RTCConnectionStore];

export default definePlugin({
    name: "RoomCalls",
    description: "Everyone in your call stands in your room. Drag people closer to hear them louder, or to a side to hear them from there. Only you hear the difference. Type /roomcall",
    tags: ["Voice", "Fun"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "roomcall",
        description: "Put everyone in your call into your room",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openRoomCall()
    }],

    start() {
        for (const store of getStores()) store.addChangeListener(onCallChange);
    },

    stop() {
        for (const store of getStores()) store.removeChangeListener(onCallChange);
        stopSound();
    }
});
