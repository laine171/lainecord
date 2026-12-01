/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { filters, mapMangledModuleLazy } from "@webpack";
import { ChannelStore, createRoot, MessageStore, PermissionsBits, PermissionStore, showToast } from "@webpack/common";
import type { Root } from "react-dom/client";

export const Reactions = mapMangledModuleLazy(".TOO_MANY_REACTIONS:", {
    add: filters.byCode("triggerFullscreenAnimation"),
    remove: filters.byCode("useTypeEndpoint:!0")
}) as { add(channelId: string, messageId: string, emoji: Emoji): void; remove(options: { channelId: string; messageId: string; emoji: Emoji; }): void; };

interface Emoji {
    id: null;
    name: string;
    animated: false;
}

const logger = new Logger("QuickReactions");
const HOLD = 380;
const MAX_MOVE = 6;
const DEFAULT_EMOJI = "❤️ 👍 👎 😂 ‼️ ❓";

const settings = definePluginSettings({
    emoji: {
        type: OptionType.STRING,
        description: "Emoji to choose from, with spaces in between. Up to 8",
        default: DEFAULT_EMOJI
    }
});

let container: HTMLElement | undefined;
let root: Root | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let start: { x: number; y: number; } | null = null;
let suppressClick = false;

export function getEmoji(text: string) {
    const list = text.trim().split(/\s+/).filter(e => /\p{Extended_Pictographic}|\p{Regional_Indicator}|‼|⁉|❓|❗/u.test(e) && e.length <= 16 && !/[\w<>:]/.test(e));
    return (list.length ? list : DEFAULT_EMOJI.split(" ")).slice(0, 8);
}

/** Message elements are called chat-messages-channel-message */
export function findMessage(target: EventTarget | null) {
    const el = (target as Element | null)?.closest?.('[id^="chat-messages-"]');
    const m = el && /^chat-messages-(\d+)-(\d+)$/.exec(el.id);
    return m ? { channelId: m[1], messageId: m[2], element: el } : null;
}

function canReact(channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return false;
    return !channel.guild_id || (PermissionStore.can(PermissionsBits.ADD_REACTIONS, channel) && PermissionStore.can(PermissionsBits.READ_MESSAGE_HISTORY, channel));
}

const hasReacted = (channelId: string, messageId: string, name: string) =>
    !!MessageStore.getMessage(channelId, messageId)?.reactions?.some((r: any) => r.me && !r.emoji.id && r.emoji.name.replace(/\uFE0F/g, "") === name.replace(/\uFE0F/g, ""));

function react(channelId: string, messageId: string, name: string) {
    close();
    const emoji: Emoji = { id: null, name, animated: false };
    try {
        if (hasReacted(channelId, messageId, name)) Reactions.remove({ channelId, messageId, emoji });
        else Reactions.add(channelId, messageId, emoji);
    } catch (e) {
        logger.error("Failed to react", e);
        showToast({ text: "That didn't work", variant: "critical" });
    }
}

function Bar({ channelId, messageId }: { channelId: string; messageId: string; }) {
    return (
        <div className="vc-tap" role="toolbar" aria-label="React">
            {getEmoji(settings.store.emoji).map(e => (
                <button key={e} type="button" aria-label={`React with ${e}`} aria-pressed={hasReacted(channelId, messageId, e)} onClick={() => react(channelId, messageId, e)}>{e}</button>
            ))}
        </div>
    );
}

function close() {
    if (!root) return;
    const old = root;
    container?.remove();
    root = container = undefined;
    setTimeout(() => old.unmount());
}

function open(channelId: string, messageId: string, x: number, y: number) {
    close();
    container = document.createElement("div");
    container.className = "vc-tap-root";
    container.style.left = `${Math.max(8, Math.min(x - 40, innerWidth - 400))}px`;
    container.style.top = `${Math.max(46, y - 66)}px`;
    document.body.append(container);
    root = createRoot(container);
    root.render(<ErrorBoundary noop onError={close}><Bar channelId={channelId} messageId={messageId} /></ErrorBoundary>);
}

function cancel() {
    clearTimeout(timer);
    timer = undefined;
    start = null;
}

function onPointerDown(e: PointerEvent) {
    suppressClick = false;
    if ((e.target as Element).closest?.(".vc-tap-root")) return;
    close();
    cancel();
    if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.altKey) return;
    // Only the bubble itself. Links, pictures and buttons do something of their own
    if (!(e.target as Element).closest?.('[id^="message-content-"]') || (e.target as Element).closest("a, button, img, video, input, textarea, [role='button']")) return;
    const found = findMessage(e.target);
    if (!found || !canReact(found.channelId)) return;

    const { clientX: x, clientY: y } = e;
    start = { x, y };
    timer = setTimeout(() => {
        cancel();
        if (!found.element?.isConnected || getSelection()?.toString()) return;
        suppressClick = true;
        open(found.channelId, found.messageId, x, y);
    }, HOLD);
}

function onPointerMove(e: PointerEvent) {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MAX_MOVE) cancel();
}

// The click that ends the hold
function onClick(e: MouseEvent) {
    if (!suppressClick) return;
    suppressClick = false;
    if ((e.target as Element).closest?.(".vc-tap-root")) return;
    e.preventDefault();
    e.stopPropagation();
}

function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Escape" || !root) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
}

const onScroll = () => {
    cancel();
    close();
};

export default definePlugin({
    name: "QuickReactions",
    description: "Hold a message bubble to react to it, like in iMessage. These are normal reactions that everyone sees",
    tags: ["Chat", "Reactions"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    start() {
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("pointermove", onPointerMove, true);
        document.addEventListener("pointerup", cancel, true);
        document.addEventListener("pointercancel", cancel, true);
        document.addEventListener("click", onClick, true);
        document.addEventListener("keydown", onKeyDown, true);
        document.addEventListener("wheel", onScroll, { capture: true, passive: true });
        window.addEventListener("blur", onScroll);
    },

    stop() {
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("pointermove", onPointerMove, true);
        document.removeEventListener("pointerup", cancel, true);
        document.removeEventListener("pointercancel", cancel, true);
        document.removeEventListener("click", onClick, true);
        document.removeEventListener("keydown", onKeyDown, true);
        document.removeEventListener("wheel", onScroll, { capture: true });
        window.removeEventListener("blur", onScroll);
        cancel();
        close();
    }
});
