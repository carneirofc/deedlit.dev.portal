"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { LuBlend, LuMoon, LuNewspaper } from "react-icons/lu";
import { EDITIONS, type Edition, editionCookie, parseEdition } from "@/lib/edition/edition";

const LOOK = {
  light: { icon: LuNewspaper, name: "Print" },
  dark: { icon: LuMoon, name: "Night" },
  comic: { icon: LuBlend, name: "Comic" },
} as const;

function show(edition: Edition) {
  document.documentElement.dataset.theme = edition;
}

export function EditionPicker() {
  const [chosen, setChosen] = useState<Edition | null>(null);

  useEffect(() => setChosen(parseEdition(document.documentElement.dataset.theme)), []);

  const choose = (edition: Edition) => {
    // biome-ignore lint/suspicious/noDocumentCookie: the inline script reads it before first paint
    document.cookie = editionCookie(edition);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !document.startViewTransition) {
      show(edition);
      setChosen(edition);
      return;
    }
    document.startViewTransition(() => {
      flushSync(() => setChosen(edition));
      show(edition);
    });
  };

  return (
    <div role="radiogroup" aria-label="Edition" className="picker edition-picker">
      {EDITIONS.map((edition) => {
        const { icon: Icon, name } = LOOK[edition];
        return (
          <label
            key={edition}
            title={`${name} edition`}
            className={`panel picker-option edition-option pick-${edition}`}
          >
            <input
              type="radio"
              name="edition"
              value={edition}
              aria-label={`${name} edition`}
              checked={chosen === edition}
              onChange={() => choose(edition)}
            />
            <Icon aria-hidden />
            <span className="edition-label">{name}</span>
          </label>
        );
      })}
    </div>
  );
}
