/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { ChannelStore, DraftType, showToast, UploadHandler, UploadManager } from "@webpack/common";

const logger = new Logger("Attach");

/** Puts a picture next to the chat box. Nothing is sent */
export function attach(file: File, channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return showToast({ text: "That chat is gone", variant: "critical" });
    try {
        UploadHandler.promptToUpload([file], channel, DraftType.ChannelMessage);
    } catch (e) {
        logger.error("promptToUpload failed", e);
        UploadManager.addFile({ file: { file, platform: 1 }, channelId, draftType: DraftType.ChannelMessage });
    }
}
