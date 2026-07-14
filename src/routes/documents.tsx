import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Grid3x3, List as ListIcon, FileSearch } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageTransition } from "@/components/PageTransition";
import { mockDocs, type Document, type Category } from "@/services/mock-documents";
import { DocIcon, categoryColor } from "@/components/DocIcon";
import { format } from "date-fns";

type Search = { q?: string };

export const Route = createFileRoute("/documents")({
  validateSearch: (s: Record<string, unknown>): Search => ({ q: typeof s.q === "string" ? s.q : "" }),
  component: DocumentsPage,
});

function useDebounce<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

function DocumentsPage() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const isChildActive = pathname !== "/documents";
  const search = Route.useSearch();
  const [q, setQ] = useState(search.q || "");
  const [cat, setCat] = useState<Category | "All">("All");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [docs, setDocs] = useState<Document[] | null>(null);
  const [page, setPage] = useState(1);
  const dq = useDebounce(q, 300);

  useEffect(() => {
    if (!isChildActive) {
      mockDocs.list().then((d) => setDocs(d.filter((x) => !x.archived)));
    }
  }, [isChildActive]);

  const filtered = useMemo(() => {
    if (!docs) return [];
    return docs.filter((d) => {
      if (cat !== "All" && d.category !== cat) return false;
      if (!dq.trim()) return true;
      const s = dq.toLowerCase();
      return (
        d.title.toLowerCase().includes(s) ||
        d.description.toLowerCase().includes(s) ||
        d.tags.some((t) => t.toLowerCase().includes(s))
      );
    });
  }, [docs, cat, dq]);

  const perPage = 8;
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const slice = filtered.slice((page - 1) * perPage, page * perPage);

  useEffect(() => { setPage(1); }, [dq, cat]);

  if (isChildActive) {
    return <Outlet />;
  }

  return (
    <PageTransition>
      <div className="space-y-6 max-w-7xl">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold">Documents</h1>
            <p className="text-sm text-muted-foreground">
              {filtered.length} document{filtered.length !== 1 ? "s" : ""}
            </p>
          </div>
          {/* Upload button removed – users can still upload via the sidebar link */}
        </div>

        <Card className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title, description, tags…"
              className="pl-10"
            />
          </div>
          <Select value={cat} onValueChange={(v) => setCat(v as Category | "All")}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              {["All", "Technical", "Finance", "Sales", "HR", "General"].map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex bg-secondary rounded-lg p-0.5">
            <button
              onClick={() => setView("grid")}
              className={`p-1.5 rounded-md transition ${view === "grid" ? "bg-white shadow-sm text-primary" : "text-muted-foreground"}`}
            >
              <Grid3x3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setView("list")}
              className={`p-1.5 rounded-md transition ${view === "list" ? "bg-white shadow-sm text-primary" : "text-muted-foreground"}`}
            >
              <ListIcon className="w-4 h-4" />
            </button>
          </div>
        </Card>

        {!docs ? (
          <div className={view === "grid" ? "grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" : "space-y-2"}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="p-16 text-center">
            <FileSearch className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No documents match your search.</p>
          </Card>
        ) : view === "grid" ? (
          <motion.div layout className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            <AnimatePresence mode="popLayout">
              {slice.map((d, i) => (
                <motion.div
                  key={d.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ delay: i * 0.04 }}
                >
                  <Link to="/documents/$id" params={{ id: d.id }}>
                    <Card className="p-4 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-1 hover:scale-[1.02] transition-all cursor-pointer group h-full">
                      <div className="aspect-[4/3] rounded-lg bg-gradient-to-br from-blue-100 to-sky-50 flex items-center justify-center mb-3 group-hover:from-blue-200 transition-colors">
                        <DocIcon type={d.fileType} className="w-12 h-12" />
                      </div>
                      <div className="flex items-center justify-between mb-2">
                        <Badge variant="outline" className={`text-[10px] ${categoryColor(d.category)}`}>
                          {d.category}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground font-mono">{d.currentVersion}</span>
                      </div>
                      <h3 className="font-semibold text-sm line-clamp-2 group-hover:text-primary transition-colors">
                        {d.title}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        {d.updatedAt ? format(new Date(d.updatedAt), "MMM d, yyyy") : "—"}
                      </p>
                    </Card>
                  </Link>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <Card className="divide-y">
            <AnimatePresence mode="popLayout">
              {slice.map((d, i) => (
                <motion.div
                  key={d.id}
                  layout
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: i * 0.03 }}
                >
                  <Link
                    to="/documents/$id"
                    params={{ id: d.id }}
                    className="flex items-center gap-4 p-4 hover:bg-accent/40 transition-colors"
                  >
                    <DocIcon type={d.fileType} className="w-8 h-8 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{d.title}</div>
                      <div className="text-xs text-muted-foreground truncate">{d.description}</div>
                    </div>
                    <Badge variant="outline" className={`hidden sm:inline-flex ${categoryColor(d.category)}`}>
                      {d.category}
                    </Badge>
                    <span className="hidden md:inline text-xs text-muted-foreground font-mono">
                      {d.currentVersion}
                    </span>
                    <span className="hidden md:inline text-xs text-muted-foreground w-24 text-right">
                      {d.updatedAt ? format(new Date(d.updatedAt), "MMM d") : "—"}
                    </span>
                  </Link>
                </motion.div>
              ))}
            </AnimatePresence>
          </Card>
        )}

        {pages > 1 && (
          <div className="flex justify-center gap-2">
            {Array.from({ length: pages }).map((_, i) => (
              <button
                key={i}
                onClick={() => setPage(i + 1)}
                className={`w-9 h-9 rounded-md text-sm font-medium transition ${page === i + 1
                  ? "bg-primary text-primary-foreground"
                  : "bg-white border border-border hover:border-primary"
                  }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </div>
    </PageTransition>
  );
}