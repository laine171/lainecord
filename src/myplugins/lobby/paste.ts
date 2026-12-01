/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showToast } from "@webpack/common";

/** Reads the clipboard only when somebody asks for it */
export async function pasteCode(use: (text: string) => boolean) {
    let text = "";
    try {
        text = await navigator.clipboard.readText();
    } catch {
        return showToast({ text: "The clipboard couldn't be read", variant: "critical" });
    }
    if (!use(text)) showToast({ text: "There is no code like that on the clipboard", variant: "critical" });
}
