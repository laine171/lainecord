/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import branding from "../../branding.json";

export const CLIENT_NAME = branding.name;
export const CLIENT_TAGLINE = branding.tagline;
export const CLIENT_VERSION = branding.version;
export const CLIENT_ACCENT = branding.accent;
export const CLIENT_AUTHOR = { name: branding.author, id: 0n };
/** The Discord account of the person who runs this client */
export const CLIENT_OWNER_ID = branding.owner.id;
export const CLIENT_OWNER_BADGE = branding.owner.badge;

/** Public half of the key that updates are signed with */
export const UPDATE_KEY = branding.updateKey;
