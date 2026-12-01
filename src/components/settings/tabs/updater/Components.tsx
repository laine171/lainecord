/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Card } from "@components/Card";
import { ErrorCard } from "@components/ErrorCard";
import { Flex } from "@components/Flex";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { Margins } from "@utils/margins";
import { classes } from "@utils/misc";
import { promptToRestart } from "@utils/promptToRestart";
import { changes, checkForUpdates, update, updateError } from "@utils/updater";
import { React, showToast, useState } from "@webpack/common";

import { runWithDispatch } from "./runWithDispatch";

function Changes({ updates }: { updates: typeof changes; }) {
    return (
        <Card>
            <Heading>Version {updates[0].hash}{updates[0].author === "beta" && " (beta)"}</Heading>
            <ul className="vc-updater-notes">
                {updates.map(({ message }, i) => <li key={i}>{message}</li>)}
            </ul>
        </Card>
    );
}

export function Updatable() {
    const [updates, setUpdates] = useState(changes);
    const [isChecking, setIsChecking] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);

    const isOutdated = (updates?.length ?? 0) > 0;

    return (
        <>
            {!updates && updateError ? (
                <>
                    <Paragraph>Couldn't check for updates</Paragraph>
                    <ErrorCard style={{ padding: "1em" }}>
                        <p>{updateError.message || "Something went wrong. Try again later."}</p>
                    </ErrorCard>
                </>
            ) : (
                <Paragraph className={Margins.bottom8}>
                    {isOutdated ? "An update is available" : "You have the latest version"}
                </Paragraph>
            )}

            {isOutdated && <Changes updates={updates} />}

            <Flex className={classes(Margins.bottom8, Margins.top8)}>
                {isOutdated && (
                    <Button
                        disabled={isUpdating || isChecking}
                        onClick={runWithDispatch(setIsUpdating, async () => {
                            if (await update()) {
                                setUpdates([]);

                                promptToRestart("relaunch", {
                                    title: "Update installed",
                                    subtitle: "Restart to use the new version. Calls will drop.",
                                    confirmText: "Restart",
                                    cancelText: "Later"
                                });
                            }
                        })}
                    >
                        Update now
                    </Button>
                )}
                <Button
                    disabled={isUpdating || isChecking}
                    onClick={runWithDispatch(setIsChecking, async () => {
                        const outdated = await checkForUpdates();

                        if (outdated) {
                            setUpdates(changes);
                        } else {
                            setUpdates([]);

                            showToast({ text: "You have the latest version", position: "bottom" });
                        }
                    })}
                >
                    Check for updates
                </Button>
            </Flex>
        </>
    );
}
