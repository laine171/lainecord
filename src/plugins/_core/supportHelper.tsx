/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2023 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { Paragraph } from "@components/Paragraph";
import { CLIENT_NAME } from "@shared/branding";
import { Devs, SUPPORT_CATEGORY_ID } from "@utils/constants";
import { confirmAction } from "@utils/discord";
import definePlugin from "@utils/types";
import { ChannelStore, ConfirmModal, openModal } from "@webpack/common";

const vesktopVersion: string = IS_VESKTOP ? VesktopNative.app.getVersion() : "0";

export function isVesktopVersionAtLeast(version: string) {
    return vesktopVersion.localeCompare(version, undefined, { numeric: true }) >= 0;
}

export const IS_UNSUPPORTED_VESKTOP_VERSION = IS_VESKTOP && !isVesktopVersionAtLeast("1.6.9");

export function showUnsupportedVesktopVersionModal() {
    confirmAction({
        title: "Outdated Vesktop",
        subtitle: "Your Vesktop is severely outdated. You will run into many issues until you update it.",
        confirmText: "Update now",
        variant: "primary",
        onConfirm() {
            VencordNative.native.openExternal("https://vesktop.dev/install");
        }
    });
}

const isSupportChannel = (channelId: string) => ChannelStore.getChannel(channelId)?.parent_id === SUPPORT_CATEGORY_ID;

// Upstream's support channels can't help with this client, so don't let users post there
export default definePlugin({
    name: "SupportHelper",
    required: true,
    description: "Stops you from asking for help in support channels that don't cover this client",
    authors: [Devs.Ven],

    onBeforeMessageSend(channelId) {
        if (!isSupportChannel(channelId)) return;

        openModal(props => (
            <ConfirmModal
                {...props}
                title="Hold on!"
                confirmText="OK"
                variant="primary"
            >
                <Paragraph>{CLIENT_NAME} is not supported in this channel, so your message was not sent.</Paragraph>
            </ConfirmModal>
        ));
        return { cancel: true };
    }
});
