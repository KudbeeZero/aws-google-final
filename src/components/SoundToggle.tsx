import React, { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { getSfxEnabled, playCue, setSfxEnabled, subscribeSfx } from "../utils/sfx";

/** Master sound mute. Shared by the app header and the Daily Run. */
export const SoundToggle: React.FC<{ className?: string }> = ({ className = "" }) => {
  const [on, setOn] = useState(() => getSfxEnabled());
  useEffect(() => subscribeSfx((p) => setOn(p.on)), []);
  return (
    <button
      type="button"
      onClick={() => {
        const next = !on;
        setSfxEnabled(next);
        if (next) playCue("tap");
      }}
      className={className}
      title={on ? "Mute game sounds" : "Turn game sounds on"}
      aria-label={on ? "Mute game sounds" : "Turn game sounds on"}
      aria-pressed={!on}
    >
      {on ? <Volume2 className="w-4 h-4 text-emerald-500" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
    </button>
  );
};
