import React, { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { getGamificationProfile, openLootCrate, previewCrateReward, subscribeGamification, RARITY_COLORS, type LootCrate, type LootItem } from "../services/gamificationService";
import { triggerHaptic } from "../utils/haptics";

/** Chests the learner has earned. Each one's contents are fixed by its rarity and shown before opening. */
export const RewardChests: React.FC = () => {
  const [profile, setProfile] = useState(getGamificationProfile);
  const [opened, setOpened] = useState<{ crate: LootCrate; rewards: LootItem[] } | null>(null);
  useEffect(() => subscribeGamification(setProfile), []);

  const crates = profile.cratesInventory;
  if (!crates.length) return null;
  const ready = crates.filter((c) => !c.isOpened).length;

  return (
    <section aria-label="Reward chests" className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
      <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <Gift className="w-5 h-5 text-[#FF9900]" /> Reward chests ({ready} ready)
      </h2>
      {opened && (
        <div role="status" className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-1">
          <p className="text-sm font-bold text-slate-900 dark:text-white">Opened: {opened.crate.title}</p>
          {opened.rewards.map((r) => (
            <p key={r.id} className="text-sm text-slate-700 dark:text-slate-200">
              {r.icon} {r.name}: {r.description}
            </p>
          ))}
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {crates.map((crate) => {
          const style = RARITY_COLORS[crate.rarity] || RARITY_COLORS.common;
          const reward = previewCrateReward(crate.rarity);
          return (
            <li key={crate.id} className={`rounded-2xl border ${style.border} ${style.bg} p-4 flex flex-col justify-between gap-3`}>
              <div>
                <p className={`font-mono text-[11px] uppercase font-bold ${style.text}`}>{crate.rarity}</p>
                <p className="text-sm font-bold text-white">{crate.title}</p>
                <p className="text-xs text-slate-300">{crate.source}</p>
                {!crate.isOpened && (
                  <p className="text-xs font-semibold text-amber-300 mt-1">
                    Contains: {reward.icon} {reward.name}
                  </p>
                )}
              </div>
              {crate.isOpened ? (
                <p className="text-xs text-slate-400 text-center">Collected</p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("success");
                    setOpened({ crate, rewards: openLootCrate(crate.id).rewards });
                  }}
                  className="min-h-[44px] rounded-xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Open chest
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
