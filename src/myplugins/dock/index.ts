/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings, Settings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";

const LIST = 'nav[class*="guilds_"]';
const ICONS = '[class*="blobContainer_"], [class*="circleIconButton_"], .vc-spot-launch';
const REACH = 110;
/** More than this and an icon grows into the ones next to it */
const MOST = 14;

const settings = definePluginSettings({
    strength: {
        type: OptionType.SLIDER,
        description: "How much icons grow, in percent",
        markers: [4, 8, 10, 12, 14],
        default: 12,
        stickToMarkers: true
    }
});

let frame = 0;
let pointerY = 0;
let icons: { el: HTMLElement; y: number; }[] = [];

/** Grows towards the pointer and fades out smoothly */
export const getScale = (distance: number, strength: number) => {
    const near = Math.max(0, 1 - Math.abs(distance) / REACH);
    return 1 + Math.min(MOST, Math.max(0, strength || 0)) / 100 * (1 - Math.cos(near * Math.PI)) / 2;
};

function apply() {
    frame = 0;
    const { strength } = settings.store;
    for (const { el, y } of icons) el.style.scale = getScale(pointerY - y, strength).toFixed(3);
}

function collect(list: Element) {
    icons = [...list.querySelectorAll<HTMLElement>(ICONS)].filter(el => !el.parentElement?.closest(ICONS)).map(el => {
        const box = el.getBoundingClientRect();
        el.style.transition = "scale 0.12s ease-out";
        return { el, y: box.top + box.height / 2 };
    });
}

function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const { el } of icons) el.style.removeProperty("scale");
    icons = [];
}

function onMove(e: PointerEvent) {
    const list = (e.target as Element).closest?.(LIST);
    if (!list || Settings.liteMode.enabled || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        if (icons.length) reset();
        return;
    }
    if (!icons.length) collect(list);
    pointerY = e.clientY;
    frame ||= requestAnimationFrame(apply);
}

// Icons are somewhere else now
function onWheel(e: Event) {
    if (icons.length && (e.target as Element).closest?.(LIST)) reset();
}

export default definePlugin({
    name: "Dock",
    description: "Server icons grow under the pointer, like the Dock on a Mac",
    tags: ["Appearance", "Servers"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    start() {
        document.addEventListener("pointermove", onMove, { passive: true });
        document.addEventListener("wheel", onWheel, { passive: true });
        document.documentElement.addEventListener("mouseleave", reset);
    },

    stop() {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("wheel", onWheel);
        document.documentElement.removeEventListener("mouseleave", reset);
        reset();
    }
});
