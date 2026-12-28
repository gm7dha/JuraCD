import { useEffect, useRef } from "react";

/** The surprise: a photo in the middle of the screen. Any tap closes it. */
export function EasterEgg({ onClose }: { onClose: () => void }) {
  const opened = useRef(performance.now());
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  // A tap too many while finding it shouldn't close it straight away.
  const close = () => performance.now() - opened.current > 700 && onClose();
  return (
    <div className="easter-egg" role="dialog" aria-label="Surprise!" onClick={close}>
      <img src={`${import.meta.env.BASE_URL}easter-egg.jpg`} alt="A happy spaniel in a teal harness, standing on a carved log" />
    </div>
  );
}
