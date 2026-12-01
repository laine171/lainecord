/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import ErrorBoundary from "@components/ErrorBoundary";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { chooseFile } from "@utils/web";
import { ChannelStore, createRoot, DraftType, Menu, SelectedChannelStore, showToast, UploadAttachmentStore, UploadManager } from "@webpack/common";

import { attach } from "./attach";
import { Editor } from "./Editor";

const logger = new Logger("PhotoMarkup");
const MAX_SIDE = 6000;
let close: (() => void) | null = null;

const fail = (text: string) => showToast({ text, variant: "critical" });

async function toCanvas(file: Blob) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas;
}

async function edit(file: File, channelId: string, replaces?: string) {
    let image: HTMLCanvasElement;
    try {
        image = await toCanvas(file);
    } catch {
        return fail("This picture can't be opened");
    }

    close?.();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    for (const type of ["keydown", "keyup", "keypress", "paste"]) container.addEventListener(type, e => e.stopPropagation());
    const closeThis = close = () => {
        if (close === closeThis) close = null;
        container.remove();
        setTimeout(() => root.unmount());
    };
    const onDone = (canvas: HTMLCanvasElement) => {
        closeThis();
        canvas.toBlob(blob => {
            if (!blob) return fail("The picture couldn't be saved");
            if (replaces) UploadManager.remove(channelId, replaces, DraftType.ChannelMessage);
            const name = file.name.replace(/\.\w+$/, "") || "picture";
            attach(new File([blob], `${name}.png`, { type: "image/png" }), channelId);
        }, "image/png");
    };
    root.render(<ErrorBoundary noop onError={closeThis}><Editor image={image} onDone={onDone} onCancel={closeThis} /></ErrorBoundary>);
}

async function fromFile(channelId: string) {
    const file = await chooseFile("image/*");
    if (file) edit(file, channelId);
}

async function fromClipboard(channelId: string) {
    try {
        for (const item of await navigator.clipboard.read()) {
            const type = item.types.find(t => t.startsWith("image/"));
            if (type) return edit(new File([await item.getType(type)], "picture.png", { type }), channelId);
        }
        fail("There is no picture on the clipboard");
    } catch (e) {
        logger.error("Failed to read the clipboard", e);
        fail("The clipboard couldn't be read");
    }
}

function getPending(channelId: string) {
    const uploads: any[] = UploadAttachmentStore.getUploads(channelId, DraftType.ChannelMessage) ?? [];
    return uploads.filter(u => u.item?.file instanceof File && u.item.file.type.startsWith("image/"));
}

export function openMarkup() {
    const channelId = SelectedChannelStore.getChannelId();
    if (!channelId || !ChannelStore.getChannel(channelId)) return;
    const pending = getPending(channelId);
    openSheet("Mark up a picture", "Draw on it, hide parts or crop it before you send it", closeSheet => (
        <>
            {pending.length > 0 && (
                <div className="vc-sheet-list">
                    {pending.map(u => (
                        <button key={u.id} type="button" className="vc-sheet-item" onClick={() => {
                            closeSheet();
                            edit(u.item.file, channelId, u.id);
                        }}><div><b>{u.filename}</b><span>Already in the chat box</span></div></button>
                    ))}
                </div>
            )}
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton onClick={() => {
                    closeSheet();
                    fromClipboard(channelId);
                }}>Paste</SheetButton>
                <SheetButton primary data-autofocus onClick={() => {
                    closeSheet();
                    fromFile(channelId);
                }}>Choose picture</SheetButton>
            </div>
        </>
    ));
}

export default definePlugin({
    name: "PhotoMarkup",
    description: "Draw on a picture, hide parts of it or crop it before you send it. Use the plus button next to the chat box, or type /markup",
    tags: ["Media", "Chat"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,

    contextMenus: {
        "channel-attach"(children) {
            children.push(<Menu.MenuItem key="vc-mark" id="vc-mark" label="Mark up a picture" action={openMarkup} />);
        }
    },

    commands: [{
        name: "markup",
        description: "Draw on a picture before you send it",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openMarkup()
    }],

    stop: () => close?.()
});
