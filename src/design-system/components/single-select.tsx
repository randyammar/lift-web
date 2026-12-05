import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ds/components/select";
import { cn } from "@ds/utils/cn";

export type SingleSelectOption = { value: string; label: string; disabled?: boolean; hint?: string };

// Single-choice ComboBox. A native <select> list is painted by the OS (blue hover, light background even
// in dark mode), so this uses the themed Radix Select: hover/selection follow --accent in both themes.
export function SingleSelect({
  options,
  value,
  onChange,
  placeholder,
  label,
  className,
  disabled,
}: {
  options: SingleSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          "h-9 w-full rounded-md px-3 text-sm focus:ring-ring data-[placeholder]:text-muted-foreground [&>span]:text-start",
          className,
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-w-[min(32rem,calc(100vw-2rem))]">
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={o.value}
            disabled={o.disabled}
            className="flex-col text-sm"
            // WPF's grey "Coming soon" line under an unavailable report
            hint={o.hint && <span className="block w-full text-end text-[10px] text-muted-foreground">{o.hint}</span>}
          >
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
