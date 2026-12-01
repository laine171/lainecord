/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Run this once. Keep the key file private and make a copy of it: installed copies only accept updates signed with it

import { generateKeyPairSync } from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join, resolve } from "path";

const root = resolve(import.meta.dirname, "..");
const keyFile = join(root, "..", "lainecord-keys", "update-key.pem");
if (existsSync(keyFile)) throw new Error("There already is a key at " + keyFile);

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
mkdirSync(dirname(keyFile), { recursive: true });
writeFileSync(keyFile, privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });

const brandingFile = join(root, "branding.json");
const branding = JSON.parse(readFileSync(brandingFile, "utf-8"));
branding.updateKey = publicKey.export({ format: "der", type: "spki" }).toString("base64");
writeFileSync(brandingFile, JSON.stringify(branding, null, 4) + "\n");
console.log("Saved to " + keyFile);
