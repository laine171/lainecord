/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { createRoot } from "@webpack/common";
import type { Root } from "react-dom/client";

import { onPrivacyChange } from "../privacyMode/state";
import { Photo, Viewer } from "./Viewer";

let root: Root | null = null;
let container: HTMLElement | null = null;
let removePrivacyListener: (() => void) | undefined;

const HOSTS = ["cdn.discordapp.com", "media.discordapp.net"];
const WRAPPER = '[class*="imageWrapper_"]';

function getUrl(href: string | undefined) {
    try {
        const url = new URL(href!);
        return url.protocol === "https:" && HOSTS.includes(url.hostname) && /\.(png|jpe?g|webp|gif|avif)$/i.test(url.pathname) ? url : null;
    } catch {
        return null;
    }
}

/** Returns null for anything that isn't a plain picture, which Discord then opens as usual */
function getPhoto(wrapper: Element): Photo | null {
    if (wrapper.querySelector("video") || wrapper.closest('[class*="hiddenSpoiler"], [class*="obscured"]')) return null;
    const img = wrapper.querySelector("img");
    const url = getUrl(wrapper.querySelector<HTMLAnchorElement>('a[class*="originalLink_"]')?.href);
    if (!img?.src || !url) return null;
    return { url: url.href, thumb: img.currentSrc || img.src, alt: img.alt };
}

function close() {
    const oldRoot = root;
    container?.remove();
    root = container = null;
    removePrivacyListener?.();
    removePrivacyListener = undefined;
    // React can't unmount while it is handling the click that got us here
    setTimeout(() => oldRoot?.unmount());
}

function onClick(e: MouseEvent) {
    if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || container) return;
    const target = e.target as Element;
    const accessories = target.closest?.('[id^="message-accessories-"]');
    const wrapper = target.closest?.(WRAPPER);
    if (!accessories || !wrapper) return;
    // Things on top of the picture, like the GIF star or edit, keep working. Some of them aren't real buttons
    const control = target.closest("button, [role='button'], a[href]:not([class*='originalLink_']), [class*='hoverButton'], [class*='avorite']");
    const img = wrapper.querySelector("img");
    if (control && wrapper.contains(control) && !(img && control.contains(img))) return;
    if (target.closest("[class*='avorite'], [class*='hoverButton']")) return;

    const photo = getPhoto(wrapper);
    if (!photo) return;
    e.preventDefault();
    e.stopImmediatePropagation();

    const photos = [...accessories.querySelectorAll(WRAPPER)].map(getPhoto).filter(p => p !== null);
    const unique = photos.filter((p, i) => photos.findIndex(q => q.url === p.url) === i);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    root.render(
        <ErrorBoundary noop onError={close}>
            <Viewer photos={unique} start={Math.max(0, unique.findIndex(p => p.url === photo.url))} onClose={close} />
        </ErrorBoundary>
    );
    // What is shown may be from someone who is hidden now
    removePrivacyListener = onPrivacyChange(close);
}

export default definePlugin({
    name: "PhotoViewer",
    description: "Opens pictures full screen with smooth zoom, and lets you swipe through the ones in the same message",
    tags: ["Media", "Appearance"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,

    start() {
        document.addEventListener("click", onClick, true);
    },

    stop() {
        document.removeEventListener("click", onClick, true);
        if (container) close();
    }
});
