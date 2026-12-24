import { type RefObject, useEffect } from "react";
import { isMoveKey, isSearchShortcut, moveIndex } from "@/features/services/lib/keyboard";

/** Marks a row's main link: what arrow keys move between and Enter opens. */
export const ROW_LINK = "data-row-link";

function rowLinks(list: HTMLElement | null): HTMLAnchorElement[] {
  return [...(list?.querySelectorAll<HTMLAnchorElement>(`a[${ROW_LINK}]`) ?? [])];
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches("input, textarea, select"))
  );
}

interface BoardKeys {
  searchRef: RefObject<HTMLInputElement | null>;
  listRef: RefObject<HTMLElement | null>;
  /** Id of the service Enter opens from the search box, if any. */
  targetId: string | null;
  onClear: () => void;
}

/**
 * Focus itself is the selection: arrows move real focus between the row links,
 * so Enter, Ctrl+Enter and the screen reader behave as on any other link.
 */
export function useBoardKeys({ searchRef, listRef, targetId, onClear }: BoardKeys) {
  useEffect(() => {
    const focusSearch = () => {
      searchRef.current?.focus();
      searchRef.current?.select();
    };

    const fromSearch = (event: KeyboardEvent) => {
      const links = rowLinks(listRef.current);
      const target = links.find((link) => link.getAttribute(ROW_LINK) === targetId);

      if (event.key === "Enter" && target) target.click();
      else if (event.key === "ArrowDown" && links.length) (target ?? links[0]).focus();
      else if (event.key === "Escape") onClear();
      else return;
      event.preventDefault();
    };

    const fromRow = (event: KeyboardEvent, links: HTMLAnchorElement[], current: number) => {
      if (event.key === "Escape") return focusSearch();
      if (!isMoveKey(event.key)) return;
      event.preventDefault();
      const boxes = links.map((link) => (link.closest("article") ?? link).getBoundingClientRect());
      const next = moveIndex(boxes, current, event.key);
      if (next < 0) focusSearch();
      else links[next].focus();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;

      if (isSearchShortcut(event, isTyping(event.target))) {
        event.preventDefault();
        focusSearch();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

      if (event.target === searchRef.current) return fromSearch(event);
      const links = rowLinks(listRef.current);
      const current = links.indexOf(event.target as HTMLAnchorElement);
      if (current >= 0) fromRow(event, links, current);
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [searchRef, listRef, targetId, onClear]);
}
