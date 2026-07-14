import { FileText, FileSpreadsheet, FileType, File as FileIcon } from "lucide-react";
import { Presentation } from "lucide-react";

export function DocIcon({ type, className = "w-5 h-5" }: { type?: string; className?: string }) {
  // Safely handle undefined/missing type
  const t = (type || "").toLowerCase();

  if (t.includes("pdf")) return <FileType className={`${className} text-red-500`} />;
  if (t.includes("xls") || t.includes("sheet")) return <FileSpreadsheet className={`${className} text-green-600`} />;
  if (t.includes("doc")) return <FileText className={`${className} text-blue-600`} />;
  if (t === "programs") {
    return <Presentation className={`${className} text-purple-500`} />;
  }
  // fallback icon for any other or missing type
  return <FileIcon className={`${className} text-muted-foreground`} />;
}

export function categoryColor(cat: string): string {
  const map: Record<string, string> = {
    Programs: "bg-purple-100 text-purple-700 border-purple-200",
    Technical: "bg-blue-100 text-blue-700 border-blue-200",
    Finance: "bg-green-100 text-green-700 border-green-200",
    Sales: "bg-purple-100 text-purple-700 border-purple-200",
    HR: "bg-pink-100 text-pink-700 border-pink-200",
    General: "bg-gray-100 text-gray-700 border-gray-200",
  };
  return map[cat] || map.General;
}