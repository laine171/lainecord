/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2022 Vendicated and contributors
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

import { useSettings } from "@api/Settings";
import { Divider } from "@components/Divider";
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { CLIENT_NAME, CLIENT_VERSION } from "@shared/branding";
import { Margins } from "@utils/margins";
import { classes } from "@utils/misc";

import { Updatable } from "./Components";

function Updater() {
    const settings = useSettings(["autoUpdate", "autoUpdateNotification", "betaUpdates"]);

    return (
        <SettingsTab>
            <div className="vc-settings-switches">
                <FormSwitch
                    title="Update automatically"
                    description="New versions install in the background and are used after the next restart"
                    value={settings.autoUpdate}
                    onChange={(v: boolean) => settings.autoUpdate = v}
                    hideBorder
                />
                <FormSwitch
                    title="Tell me when an update is installed"
                    value={settings.autoUpdateNotification}
                    onChange={(v: boolean) => settings.autoUpdateNotification = v}
                    disabled={!settings.autoUpdate}
                    hideBorder
                />
                <FormSwitch
                    title="Get beta updates"
                    description="New versions arrive before everyone else gets them, and may have more bugs. If you turn this off, you stay on your version until a newer regular one is out"
                    value={settings.betaUpdates}
                    onChange={(v: boolean) => settings.betaUpdates = v}
                    hideBorder
                />
            </div>

            <Divider className={classes(Margins.top16, Margins.bottom16)} />

            <Heading className={Margins.bottom8}>{CLIENT_NAME} {CLIENT_VERSION}</Heading>

            <Updatable />
        </SettingsTab>
    );
}

export default IS_UPDATER_DISABLED
    ? null
    : wrapTab(Updater, "Updater");
