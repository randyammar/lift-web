import { useEffect, useId, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@ds/utils/cn";
import type { AreaRef, WellRef } from "./model";
import { useTranslation } from "react-i18next";

const FIELD = "h-[26px] w-full border border-border bg-card px-1.5 text-foreground";

/**
 * Nybl.Module.Lift.Reports.UI.WellsFilterView: "Select Area/Region" (RadComboBox of the root region and its
 * fields / regions) and "Select Wells" (RadAutoCompleteBox, several wells, typed text matched anywhere in the name).
 */
export function WellsFilter({
  areas,
  wells,
  area,
  onAreaChange,
  picked,
  onPickedChange,
}: {
  areas: AreaRef[];
  wells: WellRef[];
  area: AreaRef | null;
  onAreaChange: (a: AreaRef | null) => void;
  picked: WellRef[];
  onPickedChange: (w: WellRef[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-[auto_minmax(220px,1fr)] items-center gap-x-1 gap-y-2.5 p-1 text-[13px]" data-testid="wells-filter">
      <label htmlFor="lift-report-area" className="m-1">
        {t("LiftReports_SelectAreaRegion")}
      </label>
      <select
        id="lift-report-area"
        className={FIELD}
        value={area ? areas.indexOf(area) : ""}
        onChange={(e) => onAreaChange(e.target.value === "" ? null : areas[Number(e.target.value)])}
      >
        <option value="">{t("LiftReports_SelectArea")}</option>
        {areas.map((a, i) => (
          <option key={`${a.name}-${i}`} value={i}>
            {a.displayName}
          </option>
        ))}
      </select>
      <span className="m-1">{t("LiftReports_SelectWells2")}</span>
      <MultiAutoComplete items={wells} value={picked} onChange={onPickedChange} placeholder={t("LiftReports_SelectWellS")} label={t("LiftReports_SelectWells")} />
    </div>
  );
}

/** RadAutoCompleteBox in multiple selection: picked wells as tokens, the box filters by name ("Contains"). */
function MultiAutoComplete({ items, value, onChange, placeholder, label }: { items: WellRef[]; value: WellRef[]; onChange: (v: WellRef[]) => void; placeholder: string; label: string }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    const free = items.filter((i) => !value.some((v) => v.name === i.name));
    return (q ? free.filter((i) => i.name.toLowerCase().includes(q)) : free).slice(0, 200);
  }, [items, value, text]);

  useEffect(() => {
    // composedPath: picking re-renders the list before this runs, so the clicked item may already be detached.
    const away = (e: MouseEvent) => {
      if (ref.current && !e.composedPath().includes(ref.current)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  const pick = (w: WellRef) => {
    onChange([...value, w]);
    setText("");
    setActive(0);
    input.current?.focus();
  };

  return (
    <div ref={ref} className="relative">
      <div className="flex min-h-[26px] flex-wrap items-center gap-1 border border-border bg-card px-1 py-0.5" onClick={() => input.current?.focus()}>
        {value.map((w) => (
          <span key={w.name} className="flex items-center gap-1 bg-accent px-1.5 text-[12px]" data-testid="picked-well">
            {w.name}
            <button type="button" aria-label={`Remove ${w.name}`} onClick={() => onChange(value.filter((v) => v.name !== w.name))}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          ref={input}
          aria-label={label}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          placeholder={value.length === 0 ? placeholder : ""}
          className="min-w-[80px] flex-1 bg-card text-foreground outline-none"
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, matches.length - 1));
            else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
            else if (e.key === "Enter" && matches[active]) {
              e.preventDefault();
              pick(matches[active]);
            } else if (e.key === "Backspace" && text === "" && value.length) onChange(value.slice(0, -1));
            else if (e.key === "Escape") setOpen(false);
          }}
        />
      </div>
      {open && matches.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-px max-h-[240px] w-full overflow-auto border border-border bg-card shadow">
          {matches.map((w, i) => (
            <li
              key={w.name}
              role="option"
              aria-selected={i === active}
              className={cn("cursor-pointer px-2 py-0.5", i === active && "bg-primary text-primary-foreground")}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(w);
              }}
            >
              {w.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** telerik:GroupBox — a captioned frame. */
export function GroupBox({ header, children, className }: { header: string; children: React.ReactNode; className?: string }) {
  return (
    <fieldset className={cn("border border-border px-2 pb-2", className)}>
      <legend className="px-1 text-[12px] text-foreground">{header}</legend>
      {children}
    </fieldset>
  );
}

/** Windows8 RadButton. */
export function RadButton({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cn("border border-border bg-muted px-2.5 py-1 text-foreground hover:bg-accent disabled:opacity-50 disabled:hover:bg-muted", className)} {...props} />;
}

/** RadDateTimePicker / RadDatePicker as a datetime-local / date input. */
export function DateField({
  value,
  onChange,
  disabled,
  label,
  dateOnly,
  className,
}: {
  value: Date;
  onChange: (d: Date) => void;
  disabled?: boolean;
  label: string;
  dateOnly?: boolean;
  className?: string;
}) {
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())}`;
  const text = dateOnly ? day : `${day}T${p(value.getHours())}:${p(value.getMinutes())}`;
  return (
    <input
      type={dateOnly ? "date" : "datetime-local"}
      aria-label={label}
      disabled={disabled}
      className={cn("h-[26px] border border-border bg-card px-1 text-foreground disabled:text-muted-foreground", className)}
      value={isNaN(value.getTime()) ? "" : text}
      onChange={(e) => {
        const d = new Date(dateOnly ? `${e.target.value}T00:00` : e.target.value);
        if (!isNaN(d.getTime())) onChange(d);
      }}
    />
  );
}
