/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { BadgePosition, BadgeRarity } from "@api/Badges";
import { definePluginSettings } from "@api/Settings";
import { CLIENT_AUTHOR, CLIENT_NAME, CLIENT_OWNER_BADGE, CLIENT_OWNER_ID } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";

import { OWNER_BADGE_IMAGE, OwnerBadge } from "./badge";

const settings = definePluginSettings({
    showInChat: {
        type: OptionType.BOOLEAN,
        description: "Show a small badge next to the owner's name in messages",
        default: true,
    },
    showInLists: {
        type: OptionType.BOOLEAN,
        description:
            "Show a small badge next to the owner's name in member lists and direct messages",
        default: true,
    },
});

const isOwner = (userId?: string) => !!CLIENT_OWNER_ID && userId === CLIENT_OWNER_ID;

export default definePlugin({
    name: "OwnerBadge",
    description: "Shows a badge on the owner of Lainecord. Only visible in Lainecord, and not a Discord verification",
    tags: ["Appearance"],
    authors: [CLIENT_AUTHOR],
    required: true,

    settings,

    // Discord draws this like any other badge, so size, spacing, tooltip and animations match
    userProfileBadge: {
        id: "client-owner",
        key: CLIENT_OWNER_BADGE,
        name: CLIENT_OWNER_BADGE,
        description: CLIENT_OWNER_BADGE,
        detail: `The owner of ${CLIENT_NAME}. This badge comes from ${CLIENT_NAME} and is not a Discord verification.`,
        iconSrc: OWNER_BADGE_IMAGE,
        position: BadgePosition.START,
        rarity: BadgeRarity.COMMON,
        shouldShow: ({ userId }) => isOwner(userId),
    },

    renderMessageDecoration({ message }) {
        const { showInChat } = settings.use(["showInChat"]);
        return showInChat && isOwner(message?.author?.id) ? <OwnerBadge size={16} /> : null;
    },

    renderMemberListDecorator({ user }) {
        const { showInLists } = settings.use(["showInLists"]);
        return showInLists && isOwner(user?.id) ? <OwnerBadge size={16} /> : null;
    },
});
