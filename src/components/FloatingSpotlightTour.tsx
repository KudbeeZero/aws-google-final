import React, { useEffect, useState } from "react";
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  Compass,
  Loader2,
} from "lucide-react";
import { useAudioLesson, tourGuideCover } from "../contexts/AudioLessonContext";

export const FloatingSpotlightTour: React.FC = () => {
  const {
    tourState,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    transcriptSegments,
    activeSegmentIndex,
    togglePlayPause,
    prevTourStop,
    nextTourStop,
    expandTourStudio,
    exitSpotlightTour,
  } = useAudioLesson();

  const [artFailed, setArtFailed] = useState(false);

  // Apply subtle [data-tour-active="true"] outline highlight onto matching DOM navigation targets
  useEffect(() => {
    const clearHighlights = () => {
      document.querySelectorAll('[data-tour-active="true"]').forEach((el) => {
        el.removeAttribute("data-tour-active");
      });
    };

    clearHighlights();

    if (!tourState.active || !tourState.spotlightVisible || !tourState.currentStop) {
      return clearHighlights;
    }

    const targetKey = tourState.currentStop.tourTargetKey;
    const targets = document.querySelectorAll(`[data-tour-target="${targetKey}"]`);
    targets.forEach((el) => {
      el.setAttribute("data-tour-active", "true");
    });

    return clearHighlights;
  }, [tourState.active, tourState.spotlightVisible, tourState.currentStop]);

  if (!tourState.active || !tourState.spotlightVisible || !tourState.currentStop) {
    return null;
  }

  const activeCaption =
    (activeSegmentIndex >= 0 && transcriptSegments[activeSegmentIndex]?.text) ||
    tourState.currentStop.subtitle;
  const progressPct =
    duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  return (
    <aside
      role="region"
      aria-label="Interactive Spotlight App Tour"
      className="fixed left-3 right-3 md:left-auto md:right-6 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6 md:w-[440px] z-40 rounded-2xl bg-slate-950/95 text-white backdrop-blur-2xl border border-white/12 shadow-[0_18px_48px_-10px_rgba(0,0,0,0.65)] overflow-hidden animate-fade-in"
    >
      {/* Subtle Top Progress Hairline */}
      <div className="h-1 w-full bg-white/10">
        <div
          className="h-full bg-[#FF9900] transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="px-3 py-2.5 flex items-center gap-2.5">
        {/* Compact 1:1 Tour Cover Art */}
        <div className="w-10 h-10 rounded-xl overflow-hidden bg-slate-900 border border-white/10 shrink-0 flex items-center justify-center">
          {!artFailed ? (
            <img
              src={tourGuideCover}
              alt="CloudMaster Tour"
              referrerPolicy="no-referrer"
              onError={() => setArtFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Compass className="w-5 h-5 text-[#FF9900]" />
          )}
        </div>

        {/* Stop Metadata & Live Synced Caption */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-amber-400 tabular-nums">
            <span>
              Stop {tourState.stopIndex + 1} / {tourState.totalStops}
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-white truncate font-bold">
              {tourState.currentStop.title}
            </span>
          </div>
          <p className="text-[11px] text-slate-300 truncate mt-0.5 leading-snug">
            {activeCaption}
          </p>
        </div>

        {/* Tactile 44px Spotlight Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => prevTourStop()}
            disabled={tourState.stopIndex === 0}
            className="min-w-[40px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer"
            aria-label="Previous tour stop"
            title="Previous stop"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={togglePlayPause}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#FF9900] hover:bg-amber-400 text-slate-950 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
            aria-label={isPlaying ? "Pause tour narration" : "Play tour narration"}
            title={isPlaying ? "Pause" : "Play"}
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => nextTourStop()}
            disabled={tourState.stopIndex >= tourState.totalStops - 1}
            className="min-w-[40px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer"
            aria-label="Next tour stop"
            title="Next stop"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={expandTourStudio}
            className="min-w-[40px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Expand full Podcast and Tour Studio"
            title="Open Studio"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={exitSpotlightTour}
            className="min-w-[40px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Exit Spotlight Tour"
            title="Exit Tour"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
