/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import type { Message } from "@vencord/discord-types";
import { UserStore } from "@webpack/common";

import style from "./style.css?managed";

const LIST = '[data-list-id="chat-messages"]';
let observer: MutationObserver | undefined;
let frame = 0;

/** Marks each message that the next one continues, so their bubbles join */
function markList(list: Element) {
    let el = list.firstElementChild;
    while (el) {
        const next = el.nextElementSibling;
        const message = el.firstElementChild;
        if (message?.hasAttribute("data-author-id")) {
            const after = next?.firstElementChild;
            const joined = !!after?.hasAttribute("data-author-id") && !after.className.includes("groupStart_");
            if (joined !== message.hasAttribute("data-vc-joined")) message.toggleAttribute("data-vc-joined", joined);
        }
        el = next;
    }
}

function markLists() {
    frame = 0;
    try {
        for (const list of document.querySelectorAll(LIST)) markList(list);
    } catch (e) {
        new Logger("MessageBubbles").error("Failed to join bubbles", e);
    }
}

function onMutation(records: MutationRecord[]) {
    if (frame) return;
    // Only changes in a chat matter, and many in a row are handled once
    for (const r of records) {
        const target = r.target as Element;
        if (target.matches?.(LIST) || target.closest?.(LIST)) {
            frame = requestAnimationFrame(markLists);
            return;
        }
    }
}

export default definePlugin({
    name: "MessageBubbles",
    description: "Shows messages as chat bubbles, with yours on the right in your accent color",
    tags: ["Appearance", "Chat"],
    authors: [CLIENT_AUTHOR],
    managedStyle: style,

    patches: [
        {
            // Marks which messages are yours
            find: "Message must not be a thread starter message",
            replacement: {
                match: /"aria-setsize":-1,(?=.{0,150}?#{intl::MESSAGE_A11Y_ROLE_DESCRIPTION})/,
                replace: "...$self.getMessageProps(arguments[0]),$&"
            }
        }
    ],

    start() {
        observer = new MutationObserver(onMutation);
        observer.observe(document.body, { childList: true, subtree: true });
        markLists();
    },

    stop() {
        observer?.disconnect();
        observer = undefined;
        cancelAnimationFrame(frame);
        frame = 0;
        for (const el of document.querySelectorAll("[data-vc-joined]")) el.removeAttribute("data-vc-joined");
    },

    getMessageProps(props: { message?: Message; }) {
        try {
            const authorId = props.message?.author?.id;
            return {
                "data-author-id": authorId,
                "data-is-self": !!authorId && authorId === UserStore.getCurrentUser()?.id
            };
        } catch (e) {
            new Logger("MessageBubbles").error("Failed to mark a message", e);
            return {};
        }
    }
});
