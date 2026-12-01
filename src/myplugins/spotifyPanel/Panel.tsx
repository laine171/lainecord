/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { classNameFactory } from "@utils/css";
import { insertTextIntoChatInputBox } from "@utils/discord";
import { findByPropsLazy } from "@webpack";
import { MediaEngineStore, useEffect, useReducer, useRef, useState, useStateFromStores } from "@webpack/common";
import type { ReactNode } from "react";

import { formatTime } from "../voiceIsland/parts";
import { SpotifyStore } from "../voiceIsland/SpotifyStore";
import * as api from "./api";
import { settings } from "./settings";

const cl = classNameFactory("vc-spot-");
const AudioActions = findByPropsLazy("toggleSelfMute", "toggleSelfDeaf");

const ICONS = {
    play: "M8 5.500v13l10.500-6.500z",
    pause: "M8 5.500v13M16 5.500v13",
    next: "M6 6v12l9-6zM18 6v12",
    previous: "M18 6v12l-9-6zM6 6v12",
    shuffle: "M4 7h3.500l9 10H20M4 17h3.500l2.500-2.800M13.500 9.800L16.500 7H20M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500",
    repeat: "M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1",
    volume: "M4 10v4h3l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6",
    device: "M5 5h14v10H5zM3 19h18",
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
    queue: "M4 7h16M4 12h16M4 17h10",
    library: "M5 4v16M10 4v16M15 4.500l4.500 15",
    music: "M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z",
    shrink: "M5 14h5v5M19 10h-5V5M14 10l6-6M4 20l6-6",
    grow: "M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7",
    close: "M6 6l12 12M18 6L6 18",
    add: "M12 5v14M5 12h14",
    back: "M15 5l-7 7 7 7",
    share: "M12 15V4M8 7.500L12 4l4 3.500M6 11H5v9h14v-9h-1"
};

function Icon({ name, size = 20, fill }: { name: keyof typeof ICONS; size?: number; fill?: boolean; }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth={name === "pause" ? 4 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={ICONS[name]} />
        </svg>
    );
}

function Button({ icon, label, on, big, fill, onClick }: { icon: keyof typeof ICONS; label: string; on?: boolean; big?: boolean; fill?: boolean; onClick(): void; }) {
    return (
        <button type="button" className={cl("button", { on, big })} aria-label={label} title={label} aria-pressed={on} onClick={onClick}>
            <Icon name={icon} size={big ? 30 : 20} fill={fill} />
        </button>
    );
}

/** A slider that only reports when you let go, so Spotify isn't flooded */
function Slider({ label, value, max, text, onCommit }: { label: string; value: number; max: number; text?: string; onCommit(value: number): void; }) {
    const [held, setHeld] = useState<number | null>(null);
    const shown = Math.min(max, held ?? value);
    const commit = () => {
        if (held === null) return;
        onCommit(held);
        // Keep showing the new value until Spotify reports it
        setTimeout(() => setHeld(null), 900);
    };
    return (
        <input
            type="range"
            className={cl("slider")}
            aria-label={label}
            aria-valuetext={text}
            min={0}
            max={Math.max(1, max)}
            value={shown}
            style={{ "--fill": `${max ? shown / max * 100 : 0}%` } as any}
            onChange={e => setHeld(Number(e.currentTarget.value))}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
        />
    );
}

function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
    const [state, setState] = useState<{ data?: T; error?: string; loading: boolean; }>({ loading: true });
    const [again, reload] = useReducer(n => n + 1, 0);
    useEffect(() => {
        let gone = false;
        setState(s => ({ ...s, loading: true }));
        load().then(
            data => !gone && setState({ data, loading: false }),
            e => !gone && setState({ error: e.message, loading: false })
        );
        return () => { gone = true; };
    }, [...deps, again]);
    return { ...state, reload };
}

const Hint = ({ children }: { children: ReactNode; }) => <p className={cl("hint")}>{children}</p>;

type Run = (action: Promise<unknown>, done?: string) => void;

interface ListProps<T extends api.Item> {
    items: T[];
    run: Run;
    onPlay?(item: T, index: number): Promise<unknown>;
    /** Opens what isn't a single song */
    onOpen?(item: T): void;
    current?: string;
}

const isSong = (item: api.Item) => /^spotify:(track|episode):/.test(item.uri);

function List<T extends api.Item>({ items, run, onPlay = item => api.play(item.uri), onOpen, current }: ListProps<T>) {
    return (
        <ul className={cl("list")}>
            {items.map((item, i) => {
                const opens = onOpen && !isSong(item);
                return (
                    <li key={item.uri + i}>
                        <button
                            type="button"
                            className={cl("row")}
                            aria-label={`${opens ? "Open" : "Play"} ${item.name}`}
                            aria-current={!!current && item.uri === `spotify:track:${current}`}
                            onClick={() => opens ? onOpen(item) : run(onPlay(item, i))}
                        >
                            {item.image ? <img src={item.image} alt="" loading="lazy" draggable={false} /> : <span className={cl("no-art")}><Icon name="music" size={16} /></span>}
                            <span className={cl("titles")}>
                                <b>{item.name}</b>
                                <small>{item.detail}</small>
                            </span>
                            {item.duration && <time>{formatTime(item.duration)}</time>}
                        </button>
                        {item.uri.startsWith("spotify:track:") && <Button icon="add" label={`Add ${item.name} to queue`} onClick={() => run(api.addToQueue(item.uri), "Added to queue")} />}
                        {opens && <Button icon="play" label={`Play ${item.name}`} fill onClick={() => run(api.play(item.uri))} />}
                    </li>
                );
            })}
        </ul>
    );
}

function Detail({ source, run, current }: { source: api.Item; run: Run; current?: string; }) {
    const [items, setItems] = useState<api.TrackPage["items"]>([]);
    const [page, setPage] = useState<{ next: number | null; total: number; }>({ next: 0, total: 0 });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const gone = useRef(false);

    async function load(start: number) {
        setLoading(true);
        setError("");
        try {
            const result = await api.getTracks(source, start);
            if (gone.current) return;
            setItems(old => start ? [...old, ...result.items] : result.items);
            setPage({ next: result.next, total: result.total });
        } catch (e) {
            if (!gone.current) setError((e as Error).message);
        }
        if (!gone.current) setLoading(false);
    }

    useEffect(() => {
        gone.current = false;
        load(0);
        return () => { gone.current = true; };
    }, [source.uri]);

    return (
        <>
            <div className={cl("head")}>
                {source.image ? <img src={source.image} alt="" draggable={false} /> : <span className={cl("no-art")}><Icon name="music" size={30} /></span>}
                <span className={cl("titles")}>
                    <b>{source.name}</b>
                    <small>{[source.detail, page.total ? `${page.total} songs` : ""].filter(Boolean).join(", ")}</small>
                    <span className={cl("actions")}>
                        <button type="button" className={cl("pill")} onClick={() => run(api.play(source.uri))}>Play</button>
                        <button type="button" className={cl("pill", "quiet")} onClick={() => run(api.playShuffled(source))}>Shuffle</button>
                    </span>
                </span>
            </div>
            <List items={items} run={run} current={current} onPlay={song => api.playFrom(source, song, items)} />
            {error && <Hint>{error}</Hint>}
            {loading && <Hint>Loading</Hint>}
            {!loading && !error && !items.length && <Hint>There is nothing in here.</Hint>}
            {!loading && page.next !== null && items.length > 0 && <button type="button" className={cl("pill", "quiet", "more")} onClick={() => load(page.next!)}>Show more</button>}
        </>
    );
}

function Queue({ run, trackId }: { run: Run; trackId?: string; }) {
    const { data, error, loading } = useAsync(api.getQueue, [trackId]);
    if (error) return <Hint>{error}</Hint>;
    if (!data) return <Hint>{loading ? "Loading" : ""}</Hint>;
    if (!data.length) return <Hint>Nothing is up next.</Hint>;
    // Playing one directly would throw away the rest, so skip ahead to it
    const skipTo = async (item: api.Item & { skips: number; }) => {
        for (let n = 0; n < item.skips; n++) await api.next();
    };
    return <List items={data} run={run} onPlay={skipTo} />;
}

function Playlists({ run, onOpen }: { run: Run; onOpen(item: api.Item): void; }) {
    const { data, error } = useAsync(api.getPlaylists, []);
    if (error) return <Hint>{error}</Hint>;
    if (!data) return <Hint>Loading</Hint>;
    if (!data.length) return <Hint>You have no playlists yet.</Hint>;
    return <List items={data} run={run} onOpen={onOpen} />;
}

function Search({ run, onOpen }: { run: Run; onOpen(item: api.Item): void; }) {
    const [text, setText] = useState("");
    const [query, setQuery] = useState("");
    useEffect(() => {
        const timer = setTimeout(() => setQuery(text.trim()), 400);
        return () => clearTimeout(timer);
    }, [text]);
    const { data, error, loading } = useAsync(async () => query ? await api.search(query) : null, [query]);
    const groups = Object.entries(data ?? {}).filter(([, items]) => items.length);

    return (
        <>
            <input autoFocus className={cl("search")} type="search" aria-label="Search Spotify" placeholder="Songs, albums, playlists" maxLength={100} value={text} onChange={e => setText(e.currentTarget.value)} />
            {error && <Hint>{error}</Hint>}
            {!error && query && !groups.length && <Hint>{loading ? "Searching" : "Nothing found."}</Hint>}
            {!query && <Hint>Click a song to play it, or press + to play it next.</Hint>}
            {groups.map(([name, items]) => (
                <section key={name}>
                    <h3>{name}</h3>
                    <List items={items} run={run} onOpen={onOpen} />
                </section>
            ))}
        </>
    );
}

/** Discord's own feature. It lowers every other app, and only on Windows */
function TalkOver() {
    const on = useStateFromStores([MediaEngineStore], () => MediaEngineStore.getAttenuateWhileSpeakingOthers());
    const amount = useStateFromStores([MediaEngineStore], () => MediaEngineStore.getAttenuation());
    const set = (others: boolean, strength: number) => AudioActions.setAttenuation(strength, MediaEngineStore.getAttenuateWhileSpeakingSelf(), others);
    return (
        <div className={cl("talk")}>
            <button type="button" role="switch" aria-checked={on} className={cl("talk-switch")} onClick={() => set(!on, amount || 60)}>
                <span className={cl("titles")}>
                    <b>Lower music while others talk</b>
                    <small>In calls, for all other apps too</small>
                </span>
                <i />
            </button>
            {on && <Slider label="How much" value={amount} max={100} text={`${Math.round(amount)}%`} onCommit={v => set(true, v)} />}
        </div>
    );
}

function Devices({ run }: { run: Run; }) {
    const { data, error, reload } = useAsync(api.getDevices, []);
    if (error) return <Hint>{error}</Hint>;
    if (!data) return <Hint>Loading</Hint>;
    if (!data.length) return <Hint>No devices found. Open Spotify somewhere.</Hint>;
    return (
        <ul className={cl("list")}>
            {data.map(d => (
                <li key={d.id}>
                    <button type="button" className={cl("row")} aria-current={d.active} onClick={() => run(api.setDevice(d.id).then(() => setTimeout(reload, 800)))}>
                        <span className={cl("no-art")}><Icon name="device" size={18} /></span>
                        <span className={cl("titles")}>
                            <b>{d.name}</b>
                            <small>{d.active ? "Playing here" : d.type}</small>
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

function usePlayer() {
    const track = useStateFromStores([SpotifyStore], () => SpotifyStore.track);
    const playing = useStateFromStores([SpotifyStore], () => SpotifyStore.isPlaying);
    const shuffle = useStateFromStores([SpotifyStore], () => SpotifyStore.shuffle);
    const repeat = useStateFromStores([SpotifyStore], () => SpotifyStore.repeat);
    const volume = useStateFromStores([SpotifyStore], () => SpotifyStore.volume);
    // Changes when Spotify reports a new position, for example after seeking elsewhere
    useStateFromStores([SpotifyStore], () => SpotifyStore.mPosition);
    const [, tick] = useReducer(n => n + 1, 0);
    useEffect(() => {
        if (!playing) return;
        const timer = setInterval(tick, 500);
        return () => clearInterval(timer);
    }, [playing]);
    return { track, playing, shuffle, repeat, volume, position: Math.min(SpotifyStore.position, track?.duration ?? 0) };
}

type Player = ReturnType<typeof usePlayer>;

const togglePlay = (p: Player, run: Run) => run(api.setPlaying(!p.playing));

function NowPlaying({ player, run }: { player: Player; run: Run; }) {
    const { track, playing, shuffle, repeat, volume, position } = player;
    if (!track) return (
        <div className={cl("empty")}>
            <Icon name="music" size={44} />
            <b>{api.isConnected() ? "Nothing is playing" : "Spotify isn't connected"}</b>
            <p>{api.isConnected()
                ? api.isReady() ? "Search for something, or press play in Spotify." : "Open Spotify and press play once. After that you can stay here."
                : "Connect it in Discord's settings, under Connections."}</p>
            {api.isConnected() && <button type="button" className={cl("pill")} onClick={() => VencordNative.native.openExternal("spotify:")}>Open Spotify</button>}
        </div>
    );

    const nextRepeat = repeat === "off" ? "context" : repeat === "context" ? "track" : "off";
    return (
        <div className={cl("now")}>
            {track.album?.image?.url ? <img className={cl("art")} data-playing={playing} src={track.album.image.url} alt="" draggable={false} /> : <span className={cl("art", "no-art")}><Icon name="music" size={56} /></span>}
            <div className={cl("song-row")}>
                <div className={cl("song")}>
                    <strong>{track.name}</strong>
                    <span>{track.artists.map(a => a.name).join(", ")}</span>
                </div>
                {!track.isLocal && /^[A-Za-z0-9]+$/.test(track.id ?? "") && <Button icon="share" label="Put link in chat box" onClick={() => {
                    insertTextIntoChatInputBox(`https://open.spotify.com/track/${track.id} `);
                    run(Promise.resolve(), "Link is in the chat box");
                }} />}
            </div>
            <div>
                <Slider label="Position" value={position} max={track.duration} text={formatTime(position)} onCommit={v => run(api.seek(v))} />
                <div className={cl("times")}><span>{formatTime(position)}</span><span>-{formatTime(track.duration - position)}</span></div>
            </div>
            <div className={cl("controls")}>
                <Button icon="shuffle" label="Shuffle" on={shuffle} onClick={() => run(api.setShuffle(!shuffle).then(() => {
                    SpotifyStore.shuffle = !shuffle;
                    SpotifyStore.emitChange();
                }))} />
                <Button icon="previous" label="Previous" fill onClick={() => run(api.previous())} />
                <Button icon={playing ? "pause" : "play"} label={playing ? "Pause" : "Play"} big fill onClick={() => togglePlay(player, run)} />
                <Button icon="next" label="Next" fill onClick={() => run(api.next())} />
                <span className={cl("repeat")}>
                    <Button icon="repeat" label={repeat === "track" ? "Repeating this song" : repeat === "context" ? "Repeating all" : "Repeat"} on={repeat !== "off"} onClick={() => run(api.setRepeat(nextRepeat).then(() => {
                        SpotifyStore.repeat = nextRepeat;
                        SpotifyStore.emitChange();
                    }))} />
                    {repeat === "track" && <i aria-hidden>1</i>}
                </span>
            </div>
            <div className={cl("volume")}>
                <Icon name="volume" size={18} />
                <Slider label="Volume" value={volume} max={100} text={`${Math.round(volume)}%`} onCommit={v => run(api.setVolume(v))} />
            </div>
        </div>
    );
}

const TABS = [
    ["now", "music", "Now playing"],
    ["queue", "queue", "Up next"],
    ["search", "search", "Search"],
    ["library", "library", "Playlists"],
    ["devices", "device", "Devices"]
] as const;

export function Panel({ onClose }: { onClose(): void; }) {
    const { mini, x, y } = settings.use(["mini", "x", "y"]);
    const player = usePlayer();
    const [tab, setTab] = useState<typeof TABS[number][0]>("now");
    const [detail, setDetail] = useState<api.Item | null>(null);
    const [notice, setNotice] = useState<{ text: string; error: boolean; } | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    const drag = useRef<{ dx: number; dy: number; } | null>(null);
    const art = player.track?.album?.image?.url;

    useEffect(() => {
        if (!notice) return;
        const timer = setTimeout(() => setNotice(null), 3500);
        return () => clearTimeout(timer);
    }, [notice]);

    // Keep it on screen when the window or the panel changes size
    useEffect(() => {
        const keepInside = () => ref.current && place(ref.current.offsetLeft, ref.current.offsetTop, false);
        keepInside();
        window.addEventListener("resize", keepInside);
        return () => window.removeEventListener("resize", keepInside);
    }, [mini]);

    const run: Run = (action, done) => {
        action.then(
            () => done && setNotice({ text: done, error: false }),
            e => setNotice({ text: e.message, error: true })
        );
    };

    function place(left: number, top: number, save: boolean) {
        const el = ref.current!;
        const nx = Math.min(innerWidth - el.offsetWidth - 8, Math.max(8, left));
        const ny = Math.min(innerHeight - el.offsetHeight - 8, Math.max(40, top));
        el.style.left = `${nx}px`;
        el.style.top = `${ny}px`;
        el.style.right = "auto";
        if (save) Object.assign(settings.store, { x: nx, y: ny });
    }

    const dragProps = {
        onPointerDown(e: React.PointerEvent) {
            if (e.button !== 0 || (e.target as Element).closest("button, input")) return;
            const box = ref.current!.getBoundingClientRect();
            drag.current = { dx: e.clientX - box.left, dy: e.clientY - box.top };
            e.currentTarget.setPointerCapture?.(e.pointerId);
        },
        onPointerMove(e: React.PointerEvent) {
            if (drag.current) place(e.clientX - drag.current.dx, e.clientY - drag.current.dy, false);
        },
        onPointerUp(e: React.PointerEvent) {
            if (drag.current) place(e.clientX - drag.current.dx, e.clientY - drag.current.dy, true);
            drag.current = null;
        },
        onPointerCancel: () => void (drag.current = null)
    };

    const style = x === null || y === null ? undefined : { left: x, top: y, right: "auto" };
    const glow = art && <img className={cl("glow")} src={art} alt="" aria-hidden draggable={false} />;
    const message = notice && <div className={cl("notice")} data-error={notice.error} role="status">{notice.text}</div>;

    if (mini) return (
        <div ref={ref} className={cl("panel", "mini")} style={style} role="region" aria-label="Spotify" {...dragProps}>
            {glow}
            {art ? <img className={cl("mini-art")} src={art} alt="" draggable={false} /> : <span className={cl("mini-art", "no-art")}><Icon name="music" /></span>}
            <span className={cl("titles")}>
                <b>{player.track?.name ?? "Nothing is playing"}</b>
                <small>{player.track?.artists.map(a => a.name).join(", ")}</small>
            </span>
            <Button icon={player.playing ? "pause" : "play"} label={player.playing ? "Pause" : "Play"} fill onClick={() => togglePlay(player, run)} />
            <Button icon="next" label="Next" fill onClick={() => run(api.next())} />
            <Button icon="grow" label="Bigger" onClick={() => settings.store.mini = false} />
            <Button icon="close" label="Close" onClick={onClose} />
            <span className={cl("mini-progress")}><i style={{ width: `${player.track ? player.position / player.track.duration * 100 : 0}%` }} /></span>
            {message}
        </div>
    );

    return (
        <div ref={ref} className={cl("panel")} style={style} role="region" aria-label="Spotify">
            {glow}
            <header {...dragProps}>
                {detail && <Button icon="back" label="Back" onClick={() => setDetail(null)} />}
                <h2>{TABS.find(t => t[0] === tab)![2]}</h2>
                <Button icon="shrink" label="Mini player" onClick={() => settings.store.mini = true} />
                <Button icon="close" label="Close" onClick={onClose} />
            </header>
            {/* Stays around while something is open, so a search and its scroll position aren't lost */}
            <div className={cl("body")} key={tab} hidden={!!detail}>
                {tab === "now" && <NowPlaying player={player} run={run} />}
                {tab === "queue" && <Queue run={run} trackId={player.track?.id} />}
                {tab === "search" && <Search run={run} onOpen={setDetail} />}
                {tab === "library" && <Playlists run={run} onOpen={setDetail} />}
                {tab === "devices" && <><Devices run={run} /><TalkOver /></>}
            </div>
            {detail && <div className={cl("body")} key={detail.uri}><Detail source={detail} run={run} current={player.track?.id} /></div>}
            {tab !== "now" && player.track && (
                <div className={cl("strip")}>
                    {art && <img src={art} alt="" draggable={false} />}
                    <span className={cl("titles")}>
                        <b>{player.track.name}</b>
                        <small>{player.track.artists.map(a => a.name).join(", ")}</small>
                    </span>
                    <Button icon={player.playing ? "pause" : "play"} label={player.playing ? "Pause" : "Play"} fill onClick={() => togglePlay(player, run)} />
                    <Button icon="next" label="Next" fill onClick={() => run(api.next())} />
                </div>
            )}
            <nav role="tablist" aria-label="Spotify">
                {TABS.map(([id, icon, label]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id} aria-label={label} title={label} className={cl("tab")} onClick={() => {
                        setDetail(null);
                        setTab(id);
                    }}>
                        <Icon name={icon} />
                    </button>
                ))}
            </nav>
            {message}
        </div>
    );
}
