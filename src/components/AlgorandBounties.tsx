import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Lock, Play, Trophy, Wallet } from "lucide-react";
import {
  GamificationProfile,
  LootItem,
  RARITY_COLORS,
  completeSwarmBounty,
  getGamificationProfile,
  subscribeGamification,
} from "../services/gamificationService";
import { triggerHaptic } from "../utils/haptics";

const CLAIMS_KEY = "aws_algorand_bounty_claims_v1";

interface BountyClaim {
  at: string;
  xp: number;
  rarity: string;
  insight: string;
}
type ClaimsByWallet = Record<string, Record<string, BountyClaim>>;

const readClaims = (): ClaimsByWallet => {
  try {
    return JSON.parse(localStorage.getItem(CLAIMS_KEY) || "{}") as ClaimsByWallet;
  } catch {
    return {};
  }
};

interface AlgorandBountiesProps {
  walletAddress: string;
  onConnectWallet: () => void;
}

/**
 * Swarm Agent Bounties, linked to the learner's Algorand wallet.
 * A bounty can only be accepted with a wallet linked, and each completion is recorded as a claim
 * receipt under that wallet address. Receipts are an off-chain record: nothing is sent on-chain.
 */
export const AlgorandBounties: React.FC<AlgorandBountiesProps> = ({ walletAddress, onConnectWallet }) => {
  const [profile, setProfile] = useState<GamificationProfile>(() => getGamificationProfile());
  const [claims, setClaims] = useState<ClaimsByWallet>(() => readClaims());
  const [runningId, setRunningId] = useState<string | null>(null);
  const [lastRewards, setLastRewards] = useState<{ title: string; items: LootItem[] } | null>(null);

  // Deferred: gamification updates can come from inside another component's render path.
  useEffect(() => subscribeGamification((p) => queueMicrotask(() => setProfile({ ...p }))), []);

  const bounties = profile.swarmBounties;
  const done = bounties.filter((b) => b.isCompleted).length;
  const myClaims = walletAddress ? claims[walletAddress] || {} : {};
  const short = walletAddress ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` : "";

  const accept = async (bountyId: string) => {
    if (!walletAddress || runningId) return;
    const bounty = bounties.find((b) => b.id === bountyId);
    if (!bounty || bounty.isCompleted) return;
    setRunningId(bountyId);
    triggerHaptic("medium");
    let insight = `Autonomous audit complete: ${bounty.agentName} confirms adherence to "${bounty.title}".`;
    try {
      const res = await fetch("/api/gemini/agent-insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: bounty.agentId, topic: bounty.title, context: bounty.task }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.insight === "string" && data.insight.trim()) insight = data.insight;
      }
    } catch {
      // offline or server down: the fallback line above is used
    }
    const result = completeSwarmBounty(bountyId);
    if (result.ok && result.bounty) {
      const next = readClaims();
      next[walletAddress] = {
        ...(next[walletAddress] || {}),
        [bountyId]: { at: new Date().toISOString(), xp: result.bounty.xpReward, rarity: result.bounty.crateRarity, insight },
      };
      try {
        localStorage.setItem(CLAIMS_KEY, JSON.stringify(next));
      } catch {
        // storage unavailable: the XP and crate are already banked
      }
      setClaims(next);
      setLastRewards({ title: result.bounty.title, items: result.rewards || [] });
      triggerHaptic("success");
    }
    setProfile(getGamificationProfile());
    setRunningId(null);
  };

  return (
    <div className="lg:col-span-12 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            Active Swarm Agent Bounties
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
            Deploy swarm agents to test your AWS knowledge. Each solved bounty banks XP and a reward chest, and is recorded as a
            claim receipt on your linked Algorand wallet.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {done} / {bounties.length} completed
        </span>
      </div>

      {!walletAddress ? (
        <div className="rounded-2xl border border-yellow-500/40 bg-yellow-500/5 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <Lock className="w-8 h-8 text-yellow-500 shrink-0" />
          <div className="flex-1 text-sm text-slate-700 dark:text-slate-200">
            <div className="font-bold">Link a wallet to accept bounties</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Connect Pera, or generate a free TestNet developer wallet in one click. Bounties below are read-only until then.
            </p>
          </div>
          <button
            onClick={onConnectWallet}
            className="min-h-[44px] px-5 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Wallet className="w-4 h-4" /> Link wallet
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="truncate">
            Claims will be recorded to <span className="font-mono font-bold">{short}</span>
          </span>
        </div>
      )}

      {lastRewards && (
        <div className="rounded-2xl border border-pink-500/40 bg-pink-500/5 p-4 space-y-2">
          <div className="text-sm font-bold text-slate-900 dark:text-white">Bounty solved: {lastRewards.title}</div>
          <div className="flex flex-wrap gap-2">
            {lastRewards.items.map((it) => (
              <span key={it.id} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-900 text-white border border-slate-700">
                {it.icon} {it.name}
              </span>
            ))}
          </div>
          <button onClick={() => setLastRewards(null)} className="text-xs text-slate-500 underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {bounties.map((bounty) => {
          const rarity = RARITY_COLORS[bounty.crateRarity] || RARITY_COLORS.common;
          const running = runningId === bounty.id;
          const claim = myClaims[bounty.id];
          return (
            <div
              key={bounty.id}
              className={`p-5 rounded-xl border space-y-4 flex flex-col justify-between ${
                bounty.isCompleted ? "bg-slate-900/60 border-emerald-500/40 text-slate-300" : "bg-slate-900 border-slate-800 text-white"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{bounty.agentEmoji}</span>
                    <div>
                      <div className="text-[10px] font-mono text-slate-400 uppercase">{bounty.agentName} Bounty</div>
                      <h4 className="font-black text-sm text-white leading-tight">{bounty.title}</h4>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      +{bounty.xpReward} XP
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${rarity.text} bg-black/40 border ${rarity.border}`}>
                      {bounty.crateRarity} Chest
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed bg-slate-950 p-3 rounded border border-slate-800">{bounty.task}</p>
                {claim && (
                  <div className="bg-emerald-950/40 border border-emerald-500/40 p-3 rounded text-xs text-emerald-300 font-mono space-y-1">
                    <div className="font-bold text-emerald-400">{bounty.agentName} evaluation</div>
                    <div>{claim.insight}</div>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800">
                {bounty.isCompleted ? (
                  <div className="flex items-center justify-between text-xs text-emerald-400 font-mono py-1 gap-2">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Solved, XP banked
                    </span>
                    <span className="text-[11px] text-slate-500 truncate">
                      {claim ? `Receipt on ${short}` : "Completed before a wallet was linked"}
                    </span>
                  </div>
                ) : (
                  <button
                    disabled={!walletAddress || !!runningId}
                    onClick={() => accept(bounty.id)}
                    className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-[#FF9900] hover:from-purple-500 hover:to-amber-500 text-slate-950 font-black text-xs rounded-lg shadow-md flex items-center justify-center gap-2 cursor-pointer min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {running ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Running {bounty.agentName} evaluation...
                      </>
                    ) : !walletAddress ? (
                      <>
                        <Lock className="w-4 h-4" /> Link a wallet to accept
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-slate-950" /> Accept & run bounty
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
