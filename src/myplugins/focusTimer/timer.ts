/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showNotification } from "@api/Notifications";

import { removeActivity, setActivity } from "../voiceIsland/store";

let timer: ReturnType<typeof setTimeout> | undefined;
let endsAt = 0;

export const isFocusRunning = () => timer !== undefined;
export const getFocusEnd = () => endsAt;

export function stopFocus() {
    clearTimeout(timer);
    timer = undefined;
    removeActivity("focus");
}

export function startFocus(minutes: number) {
    stopFocus();
    endsAt = Date.now() + minutes * 60_000;
    setActivity({ id: "focus", icon: "timer", title: "Focus", endsAt, action: { label: "Stop", run: stopFocus } });
    timer = setTimeout(() => {
        stopFocus();
        showNotification({
            title: "Focus timer finished",
            body: `Your ${minutes} minute timer is done.`,
            permanent: true
        });
    }, minutes * 60_000);
}
