import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@ds/utils/cn";
import { Presence } from "./motion";

/**
 * Single-choice autocomplete (contains search): type to filter, pick one item.
 * `value` is the selected item's text (null = none); typing clears the selection until an item is picked.
 */
export function AutoCompleteBox({
  items,
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  items: string[];
  value: string | null;
  onChange: (item: string | null) => void;
  placeholder?: string;
  label: string;
  className?: string;
}) {
  const [text, setText] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setText(value ?? ""), [value]);

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (q ? items.filter((i) => i.toLowerCase().includes(q)) : items).slice(0, 200);
  }, [items, text]);

  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  const pick = (item: string) => {
    setText(item);
    setOpen(false);
    onChange(item);
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        value={text}
        placeholder={placeholder}
        className="ds-input w-full"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
          if (value !== null) onChange(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, matches.length - 1));
          else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          else if (e.key === "Enter" && matches[active]) pick(matches[active]);
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      <Presence show={open && matches.length > 0} from="top" className="absolute left-0 right-0 top-full z-30">
        <ul id={listId} role="listbox" className="mt-1 max-h-[240px] overflow-auto rounded-lg border border-border bg-popover p-1 text-[12.5px] text-popover-foreground shadow-xl">
          {matches.map((m, i) => (
            <li
              key={m}
              role="option"
              aria-selected={i === active}
              className={cn("cursor-pointer rounded-md px-2 py-1", i === active ? "bg-accent text-accent-foreground" : "hover:bg-accent/60")}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(m);
              }}
              onMouseEnter={() => setActive(i)}
            >
              {m}
            </li>
          ))}
        </ul>
      </Presence>
    </div>
  );
}
