import { FileDown, FileSpreadsheet, FileText, type LucideIcon } from "lucide-react";
import { Button } from "@ds/components/button";
import { cn } from "@ds/utils/cn";

/** The WPF export icons (VectorIcons keys) → an icon and its tone. */
const EXPORT_ICONS: Record<string, { icon: LucideIcon; className: string }> = {
  ExcelFileIcon: { icon: FileSpreadsheet, className: "text-success" },
  PdfFileIcon: { icon: FileText, className: "text-danger" },
  CsvFileIcon: { icon: FileDown, className: "text-info" },
};

/** The summary views' export button: a file icon and a label ("Export" by default). */
export function ExportButton({ icon, title, onClick, label = "Export", disabled }: { icon: string; title: string; onClick: () => void; label?: string; disabled?: boolean }) {
  const def = EXPORT_ICONS[icon] ?? { icon: FileDown, className: "text-muted-foreground" };
  const Icon = def.icon;
  return (
    <Button variant="outline" size="sm" title={title} onClick={onClick} disabled={disabled}>
      <Icon className={cn("h-4 w-4", def.className)} />
      {label}
    </Button>
  );
}
