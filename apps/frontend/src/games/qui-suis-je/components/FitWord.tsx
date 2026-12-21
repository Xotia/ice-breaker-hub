import { useLayoutEffect, useRef } from "react";

const MIN_PX = 16;
const MAX_PX = 400;

/**
 * La carte, à la plus grande taille qui tient dans la place disponible, sans
 * couper les mots. Recalculée quand l'écran change (rotation).
 */
export default function FitWord({ text }: { text: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const word = wordRef.current;
    if (!box || !word) return;
    function fit() {
      if (!box || !word) return;
      let low = MIN_PX;
      let high = MAX_PX;
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        word.style.fontSize = `${mid}px`;
        const fits = word.scrollWidth <= word.clientWidth && word.offsetHeight <= box.clientHeight;
        if (fits) low = mid;
        else high = mid;
      }
      word.style.fontSize = `${low}px`;
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [text]);

  return (
    <div className="qsj-word-box" ref={boxRef}>
      <p className="qsj-word" ref={wordRef} data-testid="carte" aria-live="polite">
        {text}
      </p>
    </div>
  );
}
