/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";

export default definePlugin({
    name: "SpotifyAPI",
    description: "Lets plugins control the Spotify account that is connected to Discord",
    authors: [Devs.Ven],

    patches: [
        {
            // Adds POST, which playback controls need, and a marker to find the Spotify API by
            find: ".PLAYER_DEVICES",
            replacement: [
                {
                    match: /get:(\i)\.bind\(null,(\i\.\i)\.get\)/,
                    replace: "post:$1.bind(null,$2.post),vcSpotifyMarker:1,$&"
                },
                {
                    match: /202===\i\.status/,
                    replace: "false"
                }
            ]
        }
    ]
});
