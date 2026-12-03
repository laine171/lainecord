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
/** How much of the way to its new size an icon goes each frame. Smooth, without a transition restarting every move */
const EASE = 0.28;

const settings = definePluginSettings({
    strength: {
        type: OptionType.SLIDER,
        description: "How much icons grow, in percent",
        markers: [4, 8, 10, 12, 14],
        default: 12,
        stickToMarkers: true
    }
});

interface Icon {
    el: HTMLElement;
    y: number;
    scale: number;
}

let frame = 0;
let pointerY = 0;
let inside = false;
let icons: Icon[] = [];

/** Grows towards the pointer and fades out smoothly */
export const getScale = (distance: number, strength: number) => {
    const near = Math.max(0, 1 - Math.abs(distance) / REACH);
    return 1 + Math.min(MOST, Math.max(0, strength || 0)) / 100 * (1 - Math.cos(near * Math.PI)) / 2;
};

function animate() {
    frame = 0;
    const { strength } = settings.store;
    let moving = false;
    for (const icon of icons) {
        const target = inside ? getScale(pointerY - icon.y, strength) : 1;
        const next = Math.abs(target - icon.scale) < 0.002 ? target : icon.scale + (target - icon.scale) * EASE;
        if (next !== icon.scale) {
            icon.scale = next;
            icon.el.style.scale = next === 1 ? "" : next.toFixed(4);
            moving = true;
        }
    }
    if (moving) frame = requestAnimationFrame(animate);
    // Back to normal, so nothing is kept around
    else if (!inside) reset();
}

const kick = () => frame ||= requestAnimationFrame(animate);

function collect(list: Element) {
    icons = [...list.querySelectorAll<HTMLElement>(ICONS)].filter(el => !el.parentElement?.closest(ICONS)).map(el => {
        const box = el.getBoundingClientRect();
        // Its own layer, so growing doesn't repaint its neighbours
        el.style.willChange = "scale";
        return { el, y: box.top + box.height / 2, scale: Number(el.style.scale) || 1 };
    });
}

function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const { el } of icons) {
        el.style.removeProperty("scale");
        el.style.removeProperty("will-change");
    }
    icons = [];
}

function onMove(e: PointerEvent) {
    const list = (e.target as Element).closest?.(LIST);
    if (!list || Settings.liteMode.enabled || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        // Shrinks back smoothly instead of snapping
        if (inside) {
            inside = false;
            kick();
        }
        return;
    }
    if (!icons.length) collect(list);
    inside = true;
    pointerY = e.clientY;
    kick();
}

// Icons are somewhere else now
function onWheel(e: Event) {
    if (icons.length && (e.target as Element).closest?.(LIST)) reset();
}

function onLeave() {
    inside = false;
    kick();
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
        document.documentElement.addEventListener("mouseleave", onLeave);
    },

    stop() {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("wheel", onWheel);
        document.documentElement.removeEventListener("mouseleave", onLeave);
        inside = false;
        reset();
    }
});
