/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { findByPropsLazy } from "@webpack";

/*
 * Uses the Spotify account that is connected to Discord. Discord keeps the access and refreshes it,
 * so there is nothing to log in to, but what is allowed depends on what Discord asked Spotify for.
 */

const SpotifySocket = findByPropsLazy("getActiveSocketAndDevice");
const SpotifyAPI = findByPropsLazy("vcSpotifyMarker");

const BASE = "https://api.spotify.com/v1";

export interface Item {
    uri: string;
    name: string;
    /** Artists, owner or kind */
    detail: string;
    image?: string;
    duration?: number;
}

export interface Device {
    id: string;
    name: string;
    type: string;
    active: boolean;
}

export class SpotifyError extends Error {
    constructor(message: string, public readonly forbidden = false, public readonly temporary = false) {
        super(message);
    }
}

/** The account to use, even if nothing is playing yet */
function getSession(): { socket: { accountId: string; accessToken: string; }; device?: { id: string; }; } | null {
    try {
        return SpotifySocket.getActiveSocketAndDevice() ?? SpotifySocket.getPlayableComputerDevices()[0] ?? null;
    } catch {
        return null;
    }
}

export function isConnected() {
    try {
        return !!SpotifySocket.hasConnectedAccount();
    } catch {
        return false;
    }
}

export const isReady = () => !!getSession();

function describe(e: any, method: string) {
    const status = e?.status ?? e?.body?.error?.status;
    const reason = e?.body?.error?.reason;
    if (reason === "PREMIUM_REQUIRED") return new SpotifyError("Spotify only allows this with Premium.");
    if (reason === "NO_ACTIVE_DEVICE" || (status === 404 && method !== "get")) return new SpotifyError("Spotify isn't playing anywhere. Press play in Spotify once.");
    if (status === 401 || status === 403) return new SpotifyError("Spotify doesn't allow this through Discord.", true);
    if (status === 404 || status === 400) return new SpotifyError("Spotify can't find that.");
    if (status === 429) return new SpotifyError("That was too fast for Spotify. Wait a moment.", false, true);
    if (e instanceof SpotifyError) return e;
    return new SpotifyError("Spotify didn't answer. Try again.", false, true);
}

async function call(method: "get" | "put" | "post", path: string, options: { query?: Record<string, string | number | boolean>; body?: object; onDevice?: boolean; } = {}) {
    const session = getSession();
    if (!session) throw new SpotifyError("Open Spotify first.", false, true);

    const { onDevice, query = {}, body } = options;
    if (onDevice && session.device?.id) query.device_id ??= session.device.id;
    try {
        const res = await SpotifyAPI[method](session.socket.accountId, session.socket.accessToken, { url: BASE + path, query, body });
        return res?.body;
    } catch (e) {
        throw describe(e, method);
    }
}

const isUri = (uri: unknown): uri is string => typeof uri === "string" && /^spotify:(track|album|playlist|artist|episode|show):[A-Za-z0-9]+$/.test(uri);
const getImage = (images: any) => {
    const sorted = Array.isArray(images) ? [...images].filter(i => /^https:\/\//.test(i?.url)).sort((a, b) => (a.width ?? 0) - (b.width ?? 0)) : [];
    return (sorted.find(i => i.width >= 128) ?? sorted.at(-1))?.url as string | undefined;
};

function toItem(raw: any): Item | null {
    if (!raw || !isUri(raw.uri) || !raw.name) return null;
    const artists = raw.artists?.map((a: any) => a.name).join(", ");
    return {
        uri: raw.uri,
        name: String(raw.name),
        detail: artists || raw.show?.name || raw.owner?.display_name || (raw.type === "artist" ? "Artist" : ""),
        image: getImage(raw.album?.images ?? raw.images),
        duration: raw.duration_ms
    };
}

const toItems = (list: any): Item[] => (list ?? []).map(toItem).filter(Boolean);

export async function getQueue() {
    const body = await call("get", "/me/player/queue");
    const raw: any[] = body?.queue ?? [];
    // Spotify fills an empty queue by repeating the last song
    let end = raw.length;
    while (end > 1 && raw[end - 1]?.uri === raw[end - 2]?.uri) end--;

    const items: (Item & { skips: number; })[] = [];
    raw.slice(0, end).forEach((entry, i) => {
        // Local files can't be listed, but they still count when skipping ahead
        const item = toItem(entry);
        if (item) items.push({ ...item, skips: i + 1 });
    });
    return items;
}

export async function search(text: string) {
    const body = await call("get", "/search", { query: { q: text, type: "track,album,playlist,artist", limit: 8 } });
    return {
        Songs: toItems(body?.tracks?.items),
        Albums: toItems(body?.albums?.items),
        Playlists: toItems(body?.playlists?.items),
        Artists: toItems(body?.artists?.items)
    };
}

export async function getPlaylists() {
    const body = await call("get", "/me/playlists", { query: { limit: 50 } });
    return toItems(body?.items);
}

export interface TrackPage {
    items: (Item & { index: number; })[];
    total: number;
    /** Where the next page starts, or null at the end */
    next: number | null;
}

const PAGE = 50;

/** Where a playlist, album or artist keeps its songs */
async function getTrackPage(type: string, id: string, start: number) {
    const query = { limit: PAGE, offset: start };
    if (type === "album") return call("get", `/albums/${id}/tracks`, { query });
    if (type === "artist") {
        const body = await call("get", `/artists/${id}/top-tracks`, { query: { market: "from_token" } });
        return { items: body?.tracks, total: body?.tracks?.length };
    }
    try {
        return await call("get", `/playlists/${id}/items`, { query: { ...query, additional_types: "track,episode" } });
    } catch (e) {
        // The older name of the same list. Which one works depends on the app
        if (e instanceof SpotifyError && !e.temporary) return call("get", `/playlists/${id}/tracks`, { query: { ...query, additional_types: "track,episode" } });
        throw e;
    }
}

export async function getTracks(source: Item, start: number): Promise<TrackPage> {
    const [, type, id] = source.uri.split(":");
    let body: any;
    try {
        body = await getTrackPage(type, id, start);
    } catch (e) {
        if (!(e instanceof SpotifyError) || e.temporary) throw e;
        throw new SpotifyError(type === "playlist"
            ? "Spotify doesn't share the songs of this playlist with Discord. You can still play it."
            : "Spotify doesn't share these songs with Discord. You can still play it.", true);
    }

    const raw: any[] = body?.items ?? [];
    const items: TrackPage["items"] = [];
    raw.forEach((entry, i) => {
        const item = toItem(entry?.track ?? entry?.item ?? entry);
        if (item) items.push({ ...item, image: item.image ?? (type === "album" ? source.image : undefined), index: start + i });
    });
    const total = Number(body?.total) || raw.length;
    const end = start + raw.length;
    return { items, total, next: raw.length && end < total ? end : null };
}

/** Starts at one song and carries on with the rest */
export function playFrom(source: Item, song: Item & { index: number; }, loaded: (Item & { index: number; })[]) {
    // Spotify can't start an artist at a certain song
    const body = source.uri.startsWith("spotify:artist:")
        ? { uris: loaded.filter(i => i.index >= song.index).map(i => i.uri) }
        : { context_uri: source.uri, offset: { position: song.index } };
    return call("put", "/me/player/play", { body, onDevice: true });
}

export async function playShuffled(source: Item) {
    await setShuffle(true);
    await play(source.uri);
}

export async function getDevices(): Promise<Device[]> {
    const body = await call("get", "/me/player/devices");
    return (body?.devices ?? []).filter((d: any) => d.id && !d.is_restricted).map((d: any) => ({ id: d.id, name: String(d.name), type: String(d.type), active: !!d.is_active }));
}

export const setDevice = (id: string) => call("put", "/me/player", { body: { device_ids: [id], play: true } });

/** Songs play on their own, everything else plays as a whole */
export function play(uri: string) {
    const isSong = /^spotify:(track|episode):/.test(uri);
    return call("put", "/me/player/play", { body: isSong ? { uris: [uri] } : { context_uri: uri }, onDevice: true });
}

export const addToQueue = (uri: string) => call("post", "/me/player/queue", { query: { uri }, onDevice: true });
export const setPlaying = (playing: boolean) => call("put", playing ? "/me/player/play" : "/me/player/pause", { onDevice: true });
export const next = () => call("post", "/me/player/next", { onDevice: true });
export const previous = () => call("post", "/me/player/previous", { onDevice: true });
export const seek = (ms: number) => call("put", "/me/player/seek", { query: { position_ms: Math.round(ms) }, onDevice: true });
export const setVolume = (percent: number) => call("put", "/me/player/volume", { query: { volume_percent: Math.round(percent) }, onDevice: true });
export const setShuffle = (state: boolean) => call("put", "/me/player/shuffle", { query: { state }, onDevice: true });
export const setRepeat = (state: "off" | "track" | "context") => call("put", "/me/player/repeat", { query: { state }, onDevice: true });
