import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

/** Full-screen photo viewer: zoom in/out with the buttons, + / - keys or double-tap; arrows or swipe buttons to change photo. */
export function Lightbox({ urls, start, onClose }: { urls: string[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [z, setZ] = useState(1);
  const zoom = (d: number) => setZ((v) => Math.min(5, Math.max(1, Math.round((v + d) * 10) / 10)));
  const go = (d: number) => { setI((v) => (v + d + urls.length) % urls.length); setZ(1); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "+" || e.key === "=") zoom(0.5);
      else if (e.key === "-") zoom(-0.5);
      else if (e.key === "ArrowRight" && urls.length > 1) go(1);
      else if (e.key === "ArrowLeft" && urls.length > 1) go(-1);
    };
    window.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = prev; };
  }); // re-bound each render so it always sees the latest photo

  const btn = "grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30 disabled:opacity-30";
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <div className="flex items-center justify-between gap-2 p-3 text-white">
        <span className="text-sm">{i + 1} / {urls.length} · {Math.round(z * 100)}%</span>
        <div className="flex gap-2">
          <button type="button" className={btn} aria-label="Zoom out" disabled={z <= 1} onClick={() => zoom(-0.5)}><ZoomOut className="h-5 w-5" /></button>
          <button type="button" className={btn} aria-label="Zoom in" disabled={z >= 5} onClick={() => zoom(0.5)}><ZoomIn className="h-5 w-5" /></button>
          <button type="button" className={btn} aria-label="Reset zoom" disabled={z === 1} onClick={() => setZ(1)}><RotateCcw className="h-5 w-5" /></button>
          <button type="button" className={btn} aria-label="Close" onClick={onClose}><X className="h-5 w-5" /></button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 overflow-auto">
          <div className="flex min-h-full min-w-full items-center justify-center">
            <img
              src={urls[i]} alt="" draggable={false} onDoubleClick={() => setZ(z > 1 ? 1 : 2.5)}
              style={z === 1 ? { maxWidth: "100%", maxHeight: "calc(100vh - 64px)", objectFit: "contain" } : { width: `${z * 100}%`, maxWidth: "none", flexShrink: 0 }}
              className="select-none"
            />
          </div>
        </div>
        {urls.length > 1 && (
          <>
            <button type="button" className={btn + " absolute left-2 top-1/2 -translate-y-1/2"} aria-label="Previous photo" onClick={() => go(-1)}><ChevronLeft className="h-6 w-6" /></button>
            <button type="button" className={btn + " absolute right-2 top-1/2 -translate-y-1/2"} aria-label="Next photo" onClick={() => go(1)}><ChevronRight className="h-6 w-6" /></button>
          </>
        )}
      </div>
    </div>
  );
}
