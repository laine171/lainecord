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
