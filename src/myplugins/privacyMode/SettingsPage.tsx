/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Card } from "@components/Card";
import { Flex } from "@components/Flex";
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import { ChannelStore, GuildStore, RelationshipStore, Select, useEffect, UserStore, useState } from "@webpack/common";

import { setPrivacyMode } from "./control";
import { missing } from "./filters";
import { settings } from "./settings";
import { formatShortcut } from "./shortcut";
import { AllowKind, getAllowed, setAllowed, usePrivacy } from "./state";

const GROUP_DM = 3;

const userName = (id: string) => {
    const user = UserStore.getUser(id) as any;
    return user ? user.globalName ?? user.username : `Unknown user (${id})`;
};

function channelName(id: string) {
    const channel = ChannelStore.getChannel(id);
    if (!channel) return `Unknown group (${id})`;
    return channel.name || channel.recipients.map(userName).join(", ");
}

const guildName = (id: string) => GuildStore.getGuild(id)?.name ?? `Unknown server (${id})`;

const getCandidates: Record<AllowKind, () => string[]> = {
    users: () => [...new Set([...RelationshipStore.getFriendIDs(), ...ChannelStore.getDMUserIds()])],
    channels: () => ChannelStore.getSortedPrivateChannels().filter(c => c.type === GROUP_DM).map(c => c.id),
    guilds: () => GuildStore.getGuildIds()
};

function AllowedList({ kind, title, hint, getName }: { kind: AllowKind; title: string; hint: string; getName(id: string): string; }) {
    const active = usePrivacy();
    const ids = getAllowed(kind);
    const sortByName = (a: string, b: string) => getName(a).localeCompare(getName(b));

    return (
        <section>
            <Heading className={Margins.bottom8}>{title}</Heading>
            <Flex flexDirection="column" gap="6px">
                {!ids.length && <Paragraph>{hint}</Paragraph>}
                {ids.sort(sortByName).map(id => (
                    <Flex key={id} justifyContent="space-between" alignItems="center">
                        <Paragraph>{getName(id)}</Paragraph>
                        <Button size="small" variant="secondary" aria-label={`Hide ${getName(id)} in Privacy Mode`} onClick={() => setAllowed(kind, id, false)}>Remove</Button>
                    </Flex>
                ))}
                {/* Adding lists hidden names, so it isn't possible while they should be hidden */}
                {!active && (
                    <Select
                        placeholder="Add..."
                        options={getCandidates[kind]().filter(id => !ids.includes(id)).sort(sortByName).map(value => ({ label: getName(value), value }))}
                        closeOnSelect={true}
                        select={(id: string) => setAllowed(kind, id, true)}
                        isSelected={() => false}
                        serialize={String}
                    />
                )}
            </Flex>
        </section>
    );
}

function ShortcutInput() {
    const { shortcut } = settings.use(["shortcut"]);
    const [recording, setRecording] = useState(false);

    useEffect(() => {
        if (!recording) return;

        const onKeyDown = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.code === "Escape") return setRecording(false);

            const value = formatShortcut(e);
            if (!value) return;
            settings.store.shortcut = value;
            setRecording(false);
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    }, [recording]);

    return (
        <section>
            <Heading>Keyboard shortcut</Heading>
            <Paragraph className={Margins.bottom8}>Works while Discord is focused. Use Ctrl, Alt or a function key.</Paragraph>
            <Flex gap="8px">
                <Button size="small" variant={recording ? "primary" : "secondary"} onClick={() => setRecording(!recording)}>
                    {recording ? "Press keys, or Esc to cancel" : shortcut}
                </Button>
                <Button size="small" variant="secondary" onClick={() => settings.store.shortcut = "Ctrl+Shift+P"}>Reset</Button>
            </Flex>
        </section>
    );
}

function PrivacySettings() {
    const active = usePrivacy();
    const s = settings.use(["notifications", "autoEnable", "autoDisable", "indicator"]);

    return (
        <SettingsTab>
            <Flex flexDirection="column" gap="1.5em">
                {missing.size > 0 && (
                    <Card variant="warning">
                        <Paragraph>Some parts of Discord changed, so these can't be fully hidden right now: {[...missing].join(", ")}</Paragraph>
                    </Card>
                )}

                <div>
                    <FormSwitch
                        title="Privacy Mode"
                        description="Hides every conversation, person and server you haven't allowed below"
                        value={active}
                        onChange={v => setPrivacyMode(v, false)}
                        hideBorder
                    />
                    <FormSwitch
                        title="Turn on when streaming"
                        description="When Discord detects streaming software or you share your screen on Discord"
                        value={s.autoEnable}
                        onChange={v => settings.store.autoEnable = v}
                        hideBorder
                    />
                    <FormSwitch
                        title="Turn off when streaming ends"
                        description="Only if it was turned on automatically"
                        value={s.autoDisable}
                        onChange={v => settings.store.autoDisable = v}
                        disabled={!s.autoEnable}
                        hideBorder
                    />
                    <FormSwitch
                        title="Show an indicator"
                        description="Your viewers can see this too"
                        value={s.indicator}
                        onChange={v => settings.store.indicator = v}
                        hideBorder
                    />
                </div>

                <ShortcutInput />

                <section>
                    <Heading className={Margins.bottom8}>Notifications to hide</Heading>
                    <Select
                        options={settings.def.notifications.options}
                        closeOnSelect={true}
                        select={v => settings.store.notifications = v}
                        isSelected={v => v === s.notifications}
                        serialize={String}
                    />
                </section>

                <AllowedList kind="users" title="Allowed users and DMs" hint="Nobody yet. You can also right-click a person." getName={userName} />
                <AllowedList kind="channels" title="Allowed group chats" hint="No group chats yet. You can also right-click a group." getName={channelName} />
                <AllowedList kind="guilds" title="Allowed servers" hint="No servers yet. You can also right-click a server." getName={guildName} />
            </Flex>
        </SettingsTab>
    );
}

export default wrapTab(PrivacySettings, "Privacy Mode");
