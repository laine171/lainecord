/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showNotification } from "@api/Notifications";
import { definePluginSettings, Settings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";

const settings = definePluginSettings({
    asked: {
        type: OptionType.BOOLEAN,
        description: "Already offered Lite mode on this PC",
        default: false,
        hidden: true
    }
});

/** Graphics that make blur and glass expensive */
const WEAK_GPU = /swiftshader|basic render|llvmpipe|microsoft basic|intel\(r\) (hd|uhd)|gt [67]\d0\b|gt 1030|radeon\(tm\) r[4-7]|vega [3-8]\b/i;
const START = 20_000, WATCH = 60_000;

export interface Signs {
    freeMB: number | null;
    totalMB: number | null;
    gpu: string;
    cores: number;
    /** Share of the time Discord couldn't react, from 0 to 1 */
    stuck: number;
}

export function isStruggling({ freeMB, totalMB, gpu, cores, stuck }: Signs) {
    const reasons: string[] = [];
    if (freeMB !== null && freeMB < 3000) reasons.push("memory");
    if (totalMB !== null && totalMB < 7000) reasons.push("small memory");
    if (WEAK_GPU.test(gpu)) reasons.push("graphics");
    if (cores > 0 && cores <= 4) reasons.push("processor");
    if (stuck > 0.2) reasons.push("slow");
    return reasons;
}

function gpuName() {
    try {
        const gl = document.createElement("canvas").getContext("webgl");
        const info = gl?.getExtension("WEBGL_debug_renderer_info");
        const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
        return name;
    } catch {
        return "";
    }
}

let timer = 0;
let observer: PerformanceObserver | undefined;

function check(blocked: number, watched: number) {
    observer?.disconnect();
    observer = undefined;
    if (settings.store.asked || Settings.liteMode.enabled) return;
    let freeMB: number | null = null, totalMB: number | null = null;
    try {
        const mem = VencordNative.native.getSystemMemory?.();
        if (mem) {
            freeMB = mem.free / 1024;
            totalMB = mem.total / 1024;
        }
    } catch { }
    const reasons = isStruggling({ freeMB, totalMB, gpu: gpuName(), cores: navigator.hardwareConcurrency || 0, stuck: watched ? blocked / watched : 0 });
    if (!reasons.length) return;
    settings.store.asked = true;
    showNotification({
        title: "Make Lainecord lighter on this PC?",
        body: "Click to turn on Lite mode. Every feature stays, with less blur and fewer moving effects, so Discord is faster and uses less memory. You can turn it off in Lainecord settings.",
        permanent: true,
        onClick: () => { Settings.liteMode.enabled = true; }
    });
}

export default definePlugin({
    name: "SpeedCheck",
    description: "Once, offers Lite mode if this PC has little free memory, weak graphics, or Discord keeps getting stuck",
    tags: ["Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    start() {
        if (settings.store.asked || Settings.liteMode.enabled) return;
        let blocked = 0, from = 0;
        timer = window.setTimeout(() => {
            from = performance.now();
            try {
                observer = new PerformanceObserver(list => {
                    // Only while someone is using it. Hidden windows wait for other reasons
                    if (document.hidden) return;
                    for (const e of list.getEntries() as any[]) blocked += e.blockingDuration ?? 0;
                });
                observer.observe({ type: "long-animation-frame" });
            } catch { }
            timer = window.setTimeout(() => check(blocked, performance.now() - from), WATCH);
        }, START);
    },

    stop() {
        clearTimeout(timer);
        observer?.disconnect();
        observer = undefined;
    }
});
