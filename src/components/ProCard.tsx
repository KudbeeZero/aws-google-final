import React, { useState } from "react";
import { Crown } from "lucide-react";
import { PRO_ENABLED } from "../lib/flags";
import { useEntitlement } from "../services/useEntitlement";
import { ProPaywall } from "./ProPaywall";

/** Plan status and upgrade entry. Renders nothing unless the Pro UI flag is on and the learner is signed in. */
export const ProCard: React.FC<{ signedIn: boolean; variant?: "card" | "banner" }> = ({ signedIn, variant = "card" }) => {
  const ent = useEntitlement();
  const [open, setOpen] = useState(false);
  if (!PRO_ENABLED || !signedIn || ent.loading) return null;
  const isPro = ent.plan === "pro";
  // The labs banner only matters when the server is really gating labs behind Pro.
  if (variant === "banner" && (isPro || !ent.gating)) return null;

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-4">
        <Crown className="w-5 h-5 text-[#FF9900] shrink-0" />
        <div className="flex-1 text-sm">
          <div className="font-bold text-slate-900 dark:text-white">{isPro ? "CloudMaster Pro is active" : variant === "banner" ? "Free plan: limited lab runs per day" : "CloudMaster Pro"}</div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {isPro
              ? ent.proUntil ? `Renews or ends ${new Date(ent.proUntil).toLocaleDateString()}.` : "Thanks for supporting CloudMaster."
              : "Higher daily AI tutor, audio and sandbox lab limits."}
          </p>
        </div>
        {!isPro && (
          <button onClick={() => setOpen(true)} className="min-h-[44px] px-4 rounded-xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer cm-press">
            See Pro
          </button>
        )}
      </div>
      {open && <ProPaywall source={variant === "banner" ? "labs" : "preferences"} onClose={() => setOpen(false)} onChanged={ent.refresh} />}
    </>
  );
};
