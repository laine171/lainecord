/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import gitHash from "~git-hash";
import gitRemote from "~git-remote";

import { CLIENT_NAME } from "./branding";

export { gitHash, gitRemote };

export const VENCORD_USER_AGENT = `${CLIENT_NAME}/${gitHash}${gitRemote ? ` (https://github.com/${gitRemote})` : ""}`;
