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

import { downloadSettingsBackup, hasUndo, undoRestore, uploadSettingsBackup } from "@api/SettingsSync/offline";
import { Button } from "@components/Button";
import { Card } from "@components/Card";
import { Flex } from "@components/Flex";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { CLIENT_NAME } from "@shared/branding";
import { Margins } from "@utils/margins";
import { useAwaiter } from "@utils/react";

function BackupAndRestoreTab() {
    const [canUndo] = useAwaiter(hasUndo, { fallbackValue: false });

    return (
        <SettingsTab>
            <Flex flexDirection="column" gap="1em">
                <section>
                    <Heading className={Margins.bottom8}>Back up</Heading>
                    <Paragraph className={Margins.bottom8}>
                        Saves everything you set up in {CLIENT_NAME} to one file: themes and wallpaper, plugins, pinned chats, templates, reminders, your Privacy Mode list and custom CSS.
                    </Paragraph>
                    <Button onClick={() => downloadSettingsBackup()}>Save a backup</Button>
                </section>

                <section>
                    <Heading className={Margins.bottom8}>Restore</Heading>
                    <Paragraph className={Margins.bottom8}>
                        Replaces your current setup with the one in a backup, then asks to restart. You can undo it once.
                    </Paragraph>
                    <Flex gap="8px">
                        <Button variant="secondary" onClick={() => uploadSettingsBackup()}>Choose a backup</Button>
                        {canUndo && <Button variant="secondary" onClick={() => undoRestore()}>Undo the last restore</Button>}
                    </Flex>
                </section>

                <Card variant="warning">
                    <Paragraph>
                        Keep backups to yourself. Templates, reminders and your Privacy Mode list can contain private things, and a backup from someone else can change how {CLIENT_NAME} looks and works.
                    </Paragraph>
                </Card>
            </Flex>
        </SettingsTab>
    );
}

export default wrapTab(BackupAndRestoreTab, "Backup & Restore");
