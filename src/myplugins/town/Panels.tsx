/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SheetButton } from "@components/GlassSheet";
import { useState } from "@webpack/common";
import type { ReactNode } from "react";

import { Avatar, COLORS, PARTS } from "../lobby/avatar/options";
import { CROPS, FINDS, FISH, getLevel, getQuests, ITEMS, RARITIES, UPGRADES } from "./data";
import { formatLeft, Game } from "./game";
import { buyUpgrade, checkDay, claim, feedPet, finishArcade, getPetLevel, paintRoof, plant, PLAYS, ROOF_PRICE, sell, WATER } from "./save";
import { StarCatch } from "./StarCatch";

interface Props {
    game: Game;
    avatar: Avatar;
}

const Coins = ({ n }: { n: number; }) => <span className="vc-town-price">🪙 {n.toLocaleString()}</span>;

function Row({ icon, title, detail, children, dim }: { icon: string; title: string; detail: ReactNode; children?: ReactNode; dim?: boolean; }) {
    return (
        <div className="vc-town-row" data-dim={dim}>
            <span className="vc-town-icon" aria-hidden>{icon}</span>
            <span className="vc-town-text">
                <b>{title}</b>
                <small>{detail}</small>
            </span>
            {children}
        </div>
    );
}

function Tabs({ tabs, value, onPick }: { tabs: string[]; value: number; onPick(i: number): void; }) {
    return (
        <div className="vc-ava-tabs" role="tablist">
            {tabs.map((t, i) => <button key={t} type="button" role="tab" aria-selected={value === i} onClick={() => onPick(i)}>{t}</button>)}
        </div>
    );
}

function Market({ game }: Props) {
    const [tab, setTab] = useState(0);
    const { save } = game;
    const level = getLevel(save.xp);
    const mine = Object.keys(ITEMS).filter(id => save.items[id]);
    const sellAll = (ids: string[]) => {
        let coins = 0;
        for (const id of ids) coins += sell(save, id, save.items[id] ?? 0, Date.now());
        if (coins) game.toast("🪙", `Sold for ${coins} coins`);
    };
    return (
        <>
            <Tabs tabs={["Sell", "Upgrades", "Your roof"]} value={tab} onPick={setTab} />
            {tab === 0 && (
                <div className="vc-town-list">
                    {mine.map(id => (
                        <Row key={id} icon={ITEMS[id].icon} title={`${ITEMS[id].name} × ${save.items[id]}`} detail={`${ITEMS[id].price} coins each`}>
                            <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => {
                                sell(save, id, 1, Date.now());
                                game.changed();
                            }}>Sell one</SheetButton>
                            <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => sellAll([id])}>All, {ITEMS[id].price * save.items[id]}</SheetButton>
                        </Row>
                    ))}
                    {!mine.length && <p>You have nothing to sell yet. Go fishing, grow something or look around in the forest.</p>}
                    {mine.length > 1 && <SheetButton primary onClick={() => sellAll(mine)}>Sell everything</SheetButton>}
                </div>
            )}
            {tab === 1 && (
                <div className="vc-town-list">
                    {(Object.keys(UPGRADES) as (keyof typeof UPGRADES)[]).map(id => {
                        const u = UPGRADES[id], price = u.prices[save[id]];
                        const locked = level < u.level;
                        return (
                            <Row key={id} icon={u.icon} title={`${u.name}, level ${save[id] + 1}`} detail={id === "can" ? `Watering saves ${WATER[save.can] * 100}% of the time left` : u.detail}>
                                {price === undefined
                                    ? <small>As good as it gets</small>
                                    : (
                                        <SheetButton className="vc-sheet-button vc-sheet-small" disabled={locked || save.coins < price} onClick={() => {
                                            if (buyUpgrade(save, id)) game.toast(u.icon, `${u.name} is now level ${save[id] + 1}`);
                                        }}>{locked ? `At level ${u.level}` : <Coins n={price} />}</SheetButton>
                                    )}
                            </Row>
                        );
                    })}
                </div>
            )}
            {tab === 2 && (
                <>
                    <p>A new color for your roof costs {ROOF_PRICE} coins.</p>
                    <div className="vc-ava-colors">
                        {COLORS.map((c, i) => (
                            <button key={c} type="button" aria-label={`Roof ${i + 1}`} aria-checked={save.roof === i} disabled={save.roof !== i && save.coins < ROOF_PRICE} style={{ background: c }} onClick={() => {
                                if (paintRoof(save, i)) game.toast("🎨", "Your roof has a new color");
                            }} />
                        ))}
                    </div>
                </>
            )}
        </>
    );
}

function Board({ game }: Props) {
    const { save } = game, now = Date.now();
    const day = checkDay(save, now);
    const hasHouses = game.houses.some(h => h.hasRoom);
    return (
        <div className="vc-town-list">
            {getQuests(day.date, hasHouses).map(q => {
                const have = Math.min(q.need, day.counts[q.count] ?? 0), done = day.claimed.includes(q.id);
                return (
                    <Row key={q.id} icon={done ? "✅" : "📜"} dim={done} title={q.text} detail={<><span className="vc-town-bar"><i style={{ width: `${have / q.need * 100}%` }} /></span> {have} of {q.need}</>}>
                        <SheetButton primary={have >= q.need && !done} className={have >= q.need && !done ? undefined : "vc-sheet-button vc-sheet-small"} disabled={done || have < q.need} onClick={() => {
                            const got = claim(save, q.id, Date.now(), hasHouses);
                            if (!got) return;
                            game.toast("🪙", `${got.quest.coins} coins for your work`);
                            game.levelUp(got.level);
                        }}>{done ? "Done" : <Coins n={q.coins} />}</SheetButton>
                    </Row>
                );
            })}
            <p>New jobs in {formatLeft(new Date(new Date(now).setHours(24, 0, 0, 0)).getTime() - now)}.</p>
        </div>
    );
}

function Bag({ game }: Props) {
    const [tab, setTab] = useState(0);
    const { save } = game;
    const mine = Object.keys({ ...CROPS, ...FINDS, ...FISH }).filter(id => save.items[id]);
    const caught = Object.keys(FISH).filter(id => save.fish[id]).length;
    return (
        <>
            <Tabs tabs={["Things", `Fish book, ${caught} of ${Object.keys(FISH).length}`]} value={tab} onPick={setTab} />
            {tab === 0
                ? (
                    <div className="vc-town-grid">
                        {mine.map(id => <div key={id} title={ITEMS[id].name}><span aria-hidden>{ITEMS[id].icon}</span><b>{ITEMS[id].name}</b><small>{save.items[id]}</small></div>)}
                        {!mine.length && <p>Your bag is empty.</p>}
                    </div>
                )
                : (
                    <div className="vc-town-grid">
                        {Object.entries(FISH).map(([id, f]) => {
                            const mineOf = save.fish[id];
                            const when = [f.when === "night" ? "at night" : f.when === "day" ? "by day" : "", f.season ? `in ${f.season}` : ""].filter(Boolean).join(", ");
                            return (
                                <div key={id} data-unknown={!mineOf}>
                                    <span aria-hidden>{f.icon}</span>
                                    <b>{mineOf ? f.name : "???"}</b>
                                    <small>{mineOf ? `${mineOf.n} caught, up to ${mineOf.best} cm` : `${RARITIES[f.rarity]}${when ? `, ${when}` : ""}`}</small>
                                </div>
                            );
                        })}
                    </div>
                )}
        </>
    );
}

function Pets({ game, avatar }: Props) {
    const { save } = game;
    const name = PARTS.find(p => p.id === "pet");
    const label = name && "names" in name ? name.names[avatar.pet] : "Pet";
    if (!avatar.pet) return <p>You have no pet yet. Pick one for your avatar: type /avatar, then Pet.</p>;
    const fish = Object.keys(FISH).filter(id => id !== "boot" && save.items[id]);
    const level = getPetLevel(save);
    const start = 30 * (level - 1) ** 2, next = 30 * level ** 2;
    return (
        <div className="vc-town-list">
            <Row icon="🐾" title={`${label}, level ${level}`} detail={level < 10 ? <><span className="vc-town-bar"><i style={{ width: `${Math.min(100, (save.petXp - start) / (next - start) * 100)}%` }} /></span> Finds something extra {level * 6}% of the time</> : `Fully grown. Finds something extra ${level * 6}% of the time`} />
            {fish.map(id => (
                <Row key={id} icon={FISH[id].icon} title={`${FISH[id].name} × ${save.items[id]}`} detail={`Tastes like ${Math.max(2, Math.round(FISH[id].price * 0.6))} points`}>
                    <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => {
                        const fed = feedPet(save, id);
                        if (!fed) return;
                        if (fed.level) game.toast("🐾", `Your pet is now level ${fed.level}`);
                        else game.changed();
                    }}>Feed</SheetButton>
                </Row>
            ))}
            {!fish.length && <p>Catch some fish to feed it.</p>}
        </div>
    );
}

function Plant({ game, plot }: Props & { plot: number; }) {
    const { save } = game, level = getLevel(save.xp);
    return (
        <div className="vc-town-list">
            {Object.entries(CROPS).map(([id, c]) => {
                const locked = level < c.level;
                return (
                    <Row key={id} icon={c.icon} dim={locked} title={c.name} detail={locked ? `From level ${c.level}` : `Grows ${formatLeft(c.minutes * 60_000)}, sells for ${c.price}`}>
                        <SheetButton className="vc-sheet-button vc-sheet-small" disabled={locked || save.coins < c.seed} onClick={() => {
                            if (!plant(save, plot, id, Date.now())) return;
                            game.panel = null;
                            game.toast("🌱", `Planted: ${c.name}`);
                        }}><Coins n={c.seed} /></SheetButton>
                    </Row>
                );
            })}
        </div>
    );
}

const Help = () => (
    <div className="vc-town-list">
        <Row icon="⌨️" title="Walk" detail="WASD or the arrow keys, hold Shift to run. Or click where you want to go" />
        <Row icon="🇪" title="E or Space" detail="Use whatever is close to you" />
        <Row icon="🎣" title="Fishing" detail="Stand at the lake and press E. Press it again as soon as you see the !" />
        <Row icon="🌱" title="Garden" detail="Next to your home. Plants grow even while the town is closed, and watering helps" />
        <Row icon="📜" title="Jobs" detail="Three new ones every day, on the board near the market" />
        <Row icon="👋" title="Friends" detail="They are where Discord says they are: at the fire in calls, at the arcade in games, dancing to music. They can't see you here" />
        <Row icon="😀" title="1 to 4" detail="Wave, dance, heart and sit" />
        <Row icon="🗺️" title="B, J and Tab" detail="Bag, jobs and map" />
    </div>
);

const TITLES = { market: "Market", board: "Jobs of today", bag: "Your bag", pets: "Pim's pets", arcade: "Arcade", help: "How to play" };

export function PanelView(props: Props) {
    const { game } = props;
    const { panel, save } = game;
    if (!panel) return null;
    const day = checkDay(save, Date.now());
    return (
        <div className="vc-town-overlay" onMouseDown={e => e.target === e.currentTarget && game.back()}>
            <div className="vc-town-panel" data-wide={panel === "arcade"} role="dialog" aria-label={typeof panel === "object" ? "Plant something" : TITLES[panel]}>
                <header>
                    <h2>{typeof panel === "object" ? "Plant something" : TITLES[panel]}</h2>
                    {panel !== "arcade" && panel !== "help" && <Coins n={save.coins} />}
                    <button type="button" className="vc-sheet-close" aria-label="Close" onClick={() => game.back()}>✕</button>
                </header>
                <div className="vc-town-panel-body">
                    {typeof panel === "object" && <Plant {...props} plot={panel.plot} />}
                    {panel === "market" && <Market {...props} />}
                    {panel === "board" && <Board {...props} />}
                    {panel === "bag" && <Bag {...props} />}
                    {panel === "pets" && <Pets {...props} />}
                    {panel === "help" && <Help />}
                    {panel === "arcade" && <StarCatch avatar={props.avatar} best={save.best} playsLeft={PLAYS - day.plays} onDone={score => {
                        const got = finishArcade(save, score, Date.now());
                        game.levelUp(got.level);
                        game.changed();
                        return `${score} ${score === 1 ? "star" : "stars"}${got.record ? ". New record!" : ""}${got.coins ? `. ${got.coins} coins` : ""}`;
                    }} />}
                </div>
            </div>
        </div>
    );
}
