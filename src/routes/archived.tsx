import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Archive as ArchiveIcon, RotateCcw, FolderOpen, Clock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTransition } from "@/components/PageTransition";
import { mockDocs, type Document } from "@/services/mock-documents";
import { DocIcon, categoryColor } from "@/components/DocIcon";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { api } from "@/services/api";

// ── Extended Document interface (for archivedAt & subFolder) ──
interface ArchivedDocument extends Document {
  archivedAt?: string;
  subFolder?: string;
}

export const Route = createFileRoute("/archived")({ component: Archived });

// ── Colour map for individual cards ──
const cardColors = [
  "bg-gradient-to-br from-slate-800 to-indigo-900/40 border-indigo-500/30",
  "bg-gradient-to-br from-slate-800 to-cyan-900/40 border-cyan-500/30",
  "bg-gradient-to-br from-slate-800 to-teal-900/40 border-teal-500/30",
  "bg-gradient-to-br from-slate-800 to-pink-900/40 border-pink-500/30",
  "bg-gradient-to-br from-slate-800 to-amber-900/40 border-amber-500/30",
  "bg-gradient-to-br from-slate-800 to-purple-900/40 border-purple-500/30",
];

function Archived() {
  const navigate = useNavigate();
  const [docs, setDocs] = useState<ArchivedDocument[] | null>(null);

  const reload = async () => {
    try {
      const archivedDocs = await api.get<ArchivedDocument[]>("/documents/archived");
      setDocs(archivedDocs);
    } catch (e) {
      console.error(e);
      setDocs([]);
    }
  };

  useEffect(() => {
    reload();
  }, []);

  const handleRestore = async (doc: ArchivedDocument) => {
    try {
      await mockDocs.restore(doc.id);
      toast.success("Document restored");
      // Navigate back to the original folder
      if (doc.client) {
        navigate({
          to: "/clients",
          search: { client: doc.client, subFolder: doc.subFolder || undefined },
        });
      } else {
        reload(); // just refresh if no folder info
      }
    } catch (e) {
      toast.error("Failed to restore");
    }
  };

  return (
    <PageTransition>
      <div className="max-w-6xl mx-auto space-y-6 px-4 py-6">
        {/* Animated header */}
        <motion.div
          initial={{ opacity: 0, y: -30, filter: "blur(5px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.6, type: "spring", stiffness: 120 }}
          className="flex items-center gap-4"
        >
          <motion.div
            animate={{ rotate: [0, 10, -10, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            className="p-3 rounded-xl bg-gradient-to-br from-teal-500/20 to-cyan-500/10 border border-teal-500/30"
          >
            <ArchiveIcon className="w-7 h-7 text-teal-300 drop-shadow-[0_0_6px_rgba(45,212,191,0.6)]" />
          </motion.div>
          <div>
            <h1 className="text-3xl font-extrabold text-white tracking-tight">
              Archived Documents
            </h1>
            <p className="text-teal-200/60 text-sm">Hidden from active list. Restore to bring back.</p>
          </div>
        </motion.div>

        {docs === null ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl bg-slate-800/50" />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-16 bg-slate-900/50 rounded-xl border border-teal-500/10"
          >
            <ArchiveIcon className="w-12 h-12 mx-auto mb-3 text-slate-600" />
            <p className="text-lg font-medium text-slate-400">No archived documents.</p>
          </motion.div>
        ) : (
          <motion.div layout className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnimatePresence>
              {docs.map((d, i) => {
                const dateValue = d.archivedAt || d.updatedAt || d.updated_at;
                const displayDate = dateValue ? format(new Date(dateValue), "MMM d, yyyy") : "N/A";
                const timeAgo = dateValue ? formatDistanceToNow(new Date(dateValue), { addSuffix: true }) : "—";
                const fileType = d.fileType || d.file_type || "";
                const colorClass = cardColors[i % cardColors.length];

                return (
                  <motion.div
                    key={d.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -10 }}
                    transition={{ duration: 0.25, delay: i * 0.03 }}
                    whileHover={{ scale: 1.015, y: -2 }}
                    className={`rounded-xl border ${colorClass} p-4 backdrop-blur-sm shadow-lg hover:shadow-2xl transition-all duration-300 group`}
                  >
                    <div className="flex items-start gap-4">
                      <motion.div
                        whileHover={{ scale: 1.2, rotate: 8 }}
                        className="p-2 rounded-lg bg-white/5 shrink-0"
                      >
                        <DocIcon type={fileType} className="w-8 h-8" />
                      </motion.div>
                      <div className="flex-1 min-w-0">
                        <Link
                          to="/documents/$id"
                          params={{ id: d.id }}
                          className="text-sm font-bold text-white hover:text-teal-300 transition-colors line-clamp-2"
                        >
                          {d.title}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border ${categoryColor(d.category)}`}>
                            {d.category}
                          </span>
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {timeAgo}
                          </span>
                          <span className="text-xs text-slate-500 font-mono">{displayDate}</span>
                        </div>
                        {d.subFolder && (
                          <p className="text-xs text-teal-400/70 mt-1 flex items-center gap-1">
                            <FolderOpen className="w-3 h-3" />
                            {d.client} / {d.subFolder}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-teal-400 hover:text-teal-200 hover:bg-teal-500/10 transition-colors shrink-0 self-center"
                        onClick={() => handleRestore(d)}
                      >
                        <RotateCcw className="w-4 h-4 mr-1" />
                        <span className="hidden sm:inline">Restore</span>
                      </Button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>
    </PageTransition>
  );
}