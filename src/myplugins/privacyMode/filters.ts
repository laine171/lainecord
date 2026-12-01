/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { filters, findStore, waitFor } from "@webpack";
import { ChannelStore, GuildStore, ReadStateStore, RelationshipStore } from "@webpack/common";

import { canSeeChannel, canSeeGuild, canSeeUser, getVersion, isActive, isChannelAllowed } from "./state";

// Only patch getters that are used for display. Getters like getFlattenedGuildIds, getFriendIDs or getGuildFolders
// also feed caches and account settings (for example folder order), so filtering those would cause real changes.

const logger = new Logger("PrivacyMode");

const PENDING_INCOMING = 3;
const PENDING_OUTGOING = 4;
const SUGGESTION = 99;

type Filter = (value: any, self: any, args: any[]) => any;

interface StoreFilters {
    /** Method or getter name to its filter and the value to use if the filter fails */
    [key: string]: [filter: Filter, fallback: () => any];
}

let restores: (() => void)[] = [];
let stores: any[] = [];
let installed = false;
export const missing = new Set<string>();

// Returns the same object for the same input, because React would otherwise rerender endlessly
let cache = new WeakMap<object, { key: string; value: any; }>();
function memo<T>(input: object, extraKey: unknown, compute: () => T): T {
    const key = `${getVersion()}:${extraKey}`;
    const hit = cache.get(input);
    if (hit?.key === key) return hit.value;
    const value = compute();
    cache.set(input, { key, value });
    return value;
}

const filterArray = (predicate: (item: any) => boolean): Filter => list =>
    Array.isArray(list) ? memo(list, list.length, () => list.filter(predicate)) : list;

const empty = () => [];
const zero = () => 0;

const isMessageVisible = (message: any) => canSeeChannel(message?.channel_id ?? message?.channelId);

function getVisibleMentions() {
    let count = 0;
    for (const id of GuildStore.getGuildIds()) if (canSeeGuild(id)) count += guildReadStore?.getMentionCount(id) ?? 0;
    return count + getVisiblePrivateMentions();
}

function getVisiblePrivateMentions() {
    let count = 0;
    const channels = ChannelStore.getMutablePrivateChannels() as Record<string, any>;
    for (const id in channels) if (isChannelAllowed(channels[id])) count += ReadStateStore.getMentionCount(id);
    return count;
}

function countRelationships(type: number) {
    let count = 0;
    (RelationshipStore.getMutableRelationships() as Map<string, number>).forEach((t, id) => {
        if (t === type && canSeeUser(id)) count++;
    });
    return count;
}

export function filterGuildNodes(nodes: any[]): any[] {
    return nodes.flatMap(node => {
        if (node.type === "guild") return canSeeGuild(node.id) ? [node] : [];
        if (node.type !== "folder") return [];
        const children = filterGuildNodes(node.children ?? []);
        return children.length ? [{ ...node, children }] : [];
    });
}

function wrapGuildsTree(tree: any) {
    return memo(tree, tree.version, () => {
        const roots = filterGuildNodes(tree.getRoots());
        return new Proxy(tree, {
            get(target, key) {
                if (key === "getRoots") return () => roots;
                if (key === "version") return `${target.version}-privacy-${getVersion()}`;
                const value = Reflect.get(target, key, target);
                return typeof value === "function" ? value.bind(target) : value;
            }
        });
    });
}

function filterFriendRows(state: any) {
    const { rows } = state;
    const visible = memo(rows, rows._rows.length, () => Object.assign(
        Object.create(Object.getPrototypeOf(rows)),
        rows,
        { _rows: rows._rows.filter((r: any) => r.type !== SUGGESTION && canSeeUser(r.user?.id ?? r.key)) }
    ));
    return { ...state, rows: visible };
}

/** Results of Discord's shared search, used by Quick Switcher, forwarding and invites */
export function isResultVisible({ type, record }: any): boolean {
    switch (type) {
        case "HEADER":
        case "APPLICATION":
        case "GAME_PROFILE":
        case "IN_APP_NAVIGATION":
            return true;
        case "USER":
            return canSeeUser(record?.id);
        case "GUILD":
            return canSeeGuild(record?.id);
        case "GROUP_DM":
        case "TEXT_CHANNEL":
        case "VOICE_CHANNEL":
            return isChannelAllowed(record);
        default:
            return false;
    }
}

export function filterResults(results: any[]) {
    const visible = results.filter(isResultVisible);
    // Drop headers that have nothing left below them
    return visible.filter((r, i) => r.type !== "HEADER" || (visible[i + 1] && visible[i + 1].type !== "HEADER"));
}

// Quick Switcher keeps its selection as an index into its own list, so this has to change that list itself.
// It is rebuilt on every search and only lives while the switcher is open.
function filterQuickSwitcher(props: any) {
    const { results } = props;
    if (!Array.isArray(results)) return props;

    const visible = filterResults(results);
    if (visible.length !== results.length) results.splice(0, results.length, ...visible);
    return { ...props, selectedIndex: Math.min(props.selectedIndex, results.length - 1) };
}

// Rows of pickers that mix people, DMs and group chats
export function isRowVisible(row: any): boolean {
    const item = row?.item ?? row?.user ?? row?.channel ?? row?.record ?? row;
    if (!item || typeof item !== "object") return false;
    if (item.recipients || item.guild_id) return isChannelAllowed(item);
    return item.username !== undefined && canSeeUser(item.id);
}

const callFilter = (call: any) => isChannelAllowed(call?.channel);
let guildReadStore: any;

const STORES: Record<string, StoreFilters> = {
    PrivateChannelSortStore: {
        getPrivateChannelIds: [filterArray(canSeeChannel), empty]
    },
    PrivateChannelReadStateStore: {
        getUnreadPrivateChannelIds: [filterArray(canSeeChannel), empty]
    },
    SortedGuildStore: {
        getGuildsTree: [wrapGuildsTree, () => ({ getRoots: empty, getNode: () => undefined, allNodes: empty, size: 0, version: -1 })],
        getFastListGuildFolders: [nodes => memo(nodes, nodes.length, () => filterGuildNodes(nodes)), empty]
    },
    FriendsStore: {
        getState: [filterFriendRows, () => ({ fetching: true, section: "ONLINE", rows: { _rows: [], filter: empty, getRelationshipCounts: () => ({}) } })]
    },
    RelationshipStore: {
        getPendingCount: [() => countRelationships(PENDING_INCOMING), zero],
        getOutgoingCount: [() => countRelationships(PENDING_OUTGOING), zero],
        getSpamCount: [zero, zero],
        getPendingIgnoredCount: [zero, zero]
    },
    MessageRequestStore: {
        getMessageRequestChannelIds: [ids => memo(ids, ids.size, () => new Set([...ids].filter(canSeeChannel))), () => new Set()],
        getMessageRequestsCount: [(_, self) => self.getMessageRequestChannelIds().size, zero]
    },
    SpamMessageRequestStore: {
        getSpamChannelIds: [ids => memo(ids, ids.size, () => new Set([...ids].filter(canSeeChannel))), () => new Set()],
        getSpamChannelsCount: [(_, self) => self.getSpamChannelIds().size, zero]
    },
    GuildReadStateStore: {
        hasAnyUnread: [(_, self) => GuildStore.getGuildIds().some(id => canSeeGuild(id) && self.hasUnread(id)), () => false],
        getTotalMentionCount: [getVisibleMentions, zero],
        getTotalNotificationsMentionCount: [getVisibleMentions, zero],
        getPrivateChannelMentionCount: [getVisiblePrivateMentions, zero]
    },
    QuickSwitcherStore: {
        getProps: [filterQuickSwitcher, () => ({ theme: "dark", query: "", queryMode: null, results: [], selectedIndex: -1, seenTutorial: true, maxQueryLength: 100 })],
        getFrequentGuilds: [list => list && filterResults(list), empty],
        getChannelHistory: [filterArray(canSeeChannel), empty]
    },
    UserProfileStore: {
        getMutualGuilds: [filterArray(g => canSeeGuild(g?.guild?.id)), empty],
        getMutualFriends: [filterArray(f => canSeeUser(f?.user?.id ?? f?.key)), empty],
        getMutualFriendsCount: [(count, self, [userId]) => count == null ? count : self.getMutualFriends(userId)?.length ?? 0, zero]
    },
    NowPlayingViewStore: {
        nowPlayingCards: [empty, empty]
    },
    IncomingCallStore: {
        getIncomingCalls: [filterArray(callFilter), empty],
        getIncomingCallChannelIds: [ids => memo(ids, ids.size, () => new Set([...ids].filter(canSeeChannel))), () => new Set()],
        getFirstIncomingCallId: [id => canSeeChannel(id) ? id : null, () => null],
        hasIncomingCalls: [(_, self) => self.getIncomingCalls().length > 0, () => false]
    },
    RecentMentionsStore: {
        getMentions: [filterArray(isMessageVisible), empty],
        getSettingsFilteredMentions: [filterArray(isMessageVisible), empty]
    },
    // New DM and new group windows
    PrivateChannelRecipientsInviteStore: {
        getResults: [filterArray(isRowVisible), empty],
        getState: [
            state => ({ ...state, results: memo(state.results, state.results.length, () => state.results.filter(isRowVisible)) }),
            () => ({ query: "", selectedRow: -1, selectedUsers: new Set(), results: [], hasFriends: true, isLoading: false })
        ]
    },
    ActivityInviteModalStore: {
        getResults: [list => Array.isArray(list) ? filterArray(isRowVisible)(list, null, []) : list, empty]
    },
    FriendSuggestionStore: {
        getSuggestionCount: [zero, zero],
        getSuggestions: [empty, empty]
    },
    NotificationCenterItemsStore: {
        items: [empty, empty],
        localItems: [empty, empty]
    }
};

function findDescriptor(obj: any, key: string) {
    for (let o = obj; o; o = Object.getPrototypeOf(o)) {
        const descriptor = Object.getOwnPropertyDescriptor(o, key);
        if (descriptor) return descriptor;
    }
}

const attached = new Set<string>();

function patchStore(name: string, store: any) {
    attached.add(name);
    missing.delete(name);

    for (const [key, [filter, fallback]] of Object.entries(STORES[name])) {
        const original = findDescriptor(store, key);
        const own = Object.getOwnPropertyDescriptor(store, key);

        const run = (value: any, self: any, args: any[]) => {
            try {
                return filter(value, self, args);
            } catch (e) {
                logger.error(`Filter for ${name}.${key} failed, hiding everything instead`, e);
                return fallback();
            }
        };

        if (typeof original?.value === "function") {
            const fn = original.value;
            Object.defineProperty(store, key, {
                configurable: true,
                writable: true,
                value(this: any, ...args: any[]) {
                    const value = fn.apply(this, args);
                    return isActive() ? run(value, this, args) : value;
                }
            });
        } else if (original?.get) {
            const { get } = original;
            Object.defineProperty(store, key, {
                configurable: true,
                get(this: any) {
                    const value = get.call(this);
                    return isActive() ? run(value, this, []) : value;
                }
            });
        } else {
            missing.add(`${name}.${key}`);
            logger.warn(`${name}.${key} doesn't exist anymore`);
            continue;
        }

        restores.push(() => {
            if (own) Object.defineProperty(store, key, own);
            else delete store[key];
        });
    }

    stores.push(store);
}

export function installFilters() {
    installed = true;
    waitFor(["queryFriends", "queryGroupDMs"], patchSearches);
    for (const name of Object.keys(STORES)) {
        waitFor(filters.byStoreName(name), store => attach(name, store), { isIndirect: true });
    }
}

function attach(name: string, store: any) {
    if (!installed || attached.has(name)) return;
    if (name === "GuildReadStateStore") guildReadStore = store;
    patchStore(name, store);
}

// These only exist once their window was opened
const LAZY = new Set(["PrivateChannelRecipientsInviteStore", "ActivityInviteModalStore", "FriendSuggestionStore"]);

const SEARCHES: Record<string, (result: any) => boolean> = {
    queryFriends: isRowVisible,
    queryDMUsers: isRowVisible,
    queryGroupDMs: isRowVisible,
    queryDMChannels: isRowVisible,
    queryGuilds: result => canSeeGuild(result?.record?.id)
};

/** Search helpers that other pickers use directly */
function patchSearches(searches: any) {
    if (!installed || attached.has("searches")) return;
    attached.add("searches");

    for (const [key, predicate] of Object.entries(SEARCHES)) {
        const original = searches[key];
        if (typeof original !== "function") {
            missing.add(key);
            continue;
        }
        searches[key] = function (this: any, ...args: any[]) {
            const results = original.apply(this, args);
            return isActive() && Array.isArray(results) ? results.filter(predicate) : results;
        };
        restores.push(() => searches[key] = original);
    }
}

/** Some stores aren't exported by any module, so waitFor never sees them. Discord's own registry has all of them */
export function attachRemaining() {
    for (const name of Object.keys(STORES)) {
        if (attached.has(name)) continue;
        try {
            const store = findStore(name);
            if (store) attach(name, store);
        } catch { }
        if (!attached.has(name) && !LAZY.has(name)) missing.add(name);
    }
}

export function uninstallFilters() {
    installed = false;
    restores.forEach(restore => restore());
    restores = [];
    refreshStores();
    stores = [];
    attached.clear();
    missing.clear();
}

/** Makes everything that reads from a filtered store render again */
export function refreshStores() {
    cache = new WeakMap();
    for (const store of stores) {
        try {
            store.emitChange();
        } catch (e) {
            logger.error("Failed to refresh a store", e);
        }
    }
}
