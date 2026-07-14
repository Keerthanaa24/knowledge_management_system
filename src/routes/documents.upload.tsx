"use client";

import { api, getValidToken } from "@/services/api";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Upload, X, FileUp, Bot, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageTransition } from "@/components/PageTransition";
import { mockDocs, SAP_MODULES, type Category } from "@/services/mock-documents";
import { useAuth } from "@/lib/auth-context";
import { DocIcon } from "@/components/DocIcon";
import { toast } from "sonner";

export const Route = createFileRoute("/documents/upload")({
  ssr: false,
  validateSearch: (
    search: Record<string, unknown>
  ): { client?: string; subFolder?: string } => ({
    client: typeof search.client === "string" ? search.client : undefined,
    subFolder: typeof search.subFolder === "string" ? search.subFolder : undefined,
  }),
  component: UploadPage,
});

function UploadPage() {
  const nav = useNavigate();
  const { client: preselectedClient, subFolder: preselectedSubFolder } =
    Route.useSearch();
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState<Category>("Technical");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [programType, setProgramType] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ── AI Auto‑Fill states ──
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const client = preselectedClient || "";

  const [selectedModule, setSelectedModule] = useState<string>("All");
  const [selectedActivity, setSelectedActivity] = useState<string>("All");
  const [selectedSubActivity, setSelectedSubActivity] = useState<string>("All");

  const availableActivities = useMemo(() => {
    if (selectedModule === "All") return [];
    const mod = SAP_MODULES.find((m) => m.name === selectedModule);
    return mod ? mod.activities : [];
  }, [selectedModule]);

  const availableSubActivities = useMemo(() => {
    if (selectedActivity === "All") return [];
    const act = availableActivities.find((a) => a.name === selectedActivity);
    return act ? act.subActivities : [];
  }, [selectedActivity, availableActivities]);

  useEffect(() => {
    setSelectedActivity("All");
    setSelectedSubActivity("All");
  }, [selectedModule]);
  useEffect(() => {
    setSelectedSubActivity("All");
  }, [selectedActivity]);

  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

  // ── AI Auto‑Fill function ──
  const handleAutoFill = async () => {
    if (!file) {
      toast.error("Please select a file first.");
      return;
    }
    setIsAnalyzing(true);
    try {
      const token = localStorage.getItem("access_token");
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_BASE}/documents/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (!response.ok) throw new Error("Analysis failed");

      const metadata = await response.json();

      // Populate form fields
      setTitle(metadata.title || file.name.replace(/\.[^.]+$/, ""));
      setDesc(metadata.description || "");
      setCat(metadata.category as Category || "Technical");
      if (metadata.tags) {
        const tagList = metadata.tags.split(",").map((t: string) => t.trim()).filter(Boolean);
        setTags(tagList);
      }
      setSelectedModule(metadata.module || "All");
      setSelectedActivity(metadata.activity || "All");
      setSelectedSubActivity(metadata.subActivity || "All");

      toast.success("AI auto‑fill complete!");
    } catch (err: any) {
      toast.error(err.message || "Auto‑fill failed");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDrag(false);
      if (e.dataTransfer.files?.[0]) {
        const f = e.dataTransfer.files[0];
        setFile(f);
        if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
      }
    },
    [title]
  );

  const addTag = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const t = tagInput.trim().replace(/,$/, "");
      if (t && !tags.includes(t)) setTags([...tags, t]);
      setTagInput("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please select a file");
      return;
    }
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }

    setUploading(true);
    setProgress(0);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", title.trim());
    formData.append("description", desc.trim());
    formData.append("category", cat);
    formData.append("tags", tags.join(","));
    formData.append("client", client.trim() || "General");
    if (preselectedSubFolder) formData.append("subFolder", preselectedSubFolder);
    if (selectedModule !== "All") formData.append("module", selectedModule);
    if (selectedActivity !== "All") formData.append("activity", selectedActivity);
    if (selectedSubActivity !== "All") formData.append("subActivity", selectedSubActivity);

    const token = await getValidToken();
    if (!token) throw new Error("Not authenticated");

    try {
      const response = await fetch(`${API_BASE}/documents/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) throw new Error("Upload failed");

      const doc = await response.json();
      setProgress(100);
      toast.success("Document uploaded successfully");
      setTimeout(() => {
        nav({ to: "/documents/$id", params: { id: doc.id } });
      }, 400);
    } catch (error: any) {
      toast.error(error.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <PageTransition>
      <div className="min-h-screen bg-gray-950 relative overflow-hidden">
        {/* Floating background animations */}
        <motion.div
          className="absolute top-20 left-10 w-96 h-96 bg-teal-500/5 rounded-full blur-3xl pointer-events-none"
          animate={{ x: [0, 30, 0], y: [0, -40, 0] }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute bottom-20 right-10 w-72 h-72 bg-cyan-400/5 rounded-full blur-3xl pointer-events-none"
          animate={{ x: [0, -40, 0], y: [0, 30, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 w-64 h-64 bg-emerald-300/5 rounded-full blur-3xl pointer-events-none"
          animate={{ scale: [1, 1.2, 1], rotate: [0, 45, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
        />

        <div className="max-w-3xl mx-auto space-y-2 py-2 px-4 relative z-10">
          <div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text text-transparent">
              Upload Document
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Add a new document to {preselectedClient || "selected client"}
              {preselectedSubFolder ? ` / ${preselectedSubFolder}` : ""}.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2" noValidate>
            {/* Drag & drop zone – reduced padding & icon */}
            <Card className="p-1 !bg-gradient-to-br !from-blue-100 !to-emerald-100 border-gray-200 shadow-lg" style={{ background: 'none' }}>
              <motion.div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
                onClick={() => inputRef.current?.click()}
                animate={{
                  borderColor: drag
                    ? "var(--color-primary)"
                    : "var(--color-border)",
                  boxShadow: drag
                    ? "0 0 0 4px oklch(0.55 0.22 260 / 0.2)"
                    : "none",
                }}
                className="border-2 border-dashed rounded-xl p-4 text-center cursor-pointer bg-transparent hover:bg-white/20 transition-colors"
              >
                <input
                  ref={inputRef}
                  type="file"
                  id="fileInput"
                  name="fileInput"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFile(f);
                      if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
                    }
                  }}
                />
                {file ? (
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex items-center justify-center gap-4 text-gray-800"
                  >
                    <DocIcon
                      type={file.name.split(".").pop() || ""}
                      className="w-10 h-10"
                    />
                    <div className="text-left">
                      <div className="font-medium">{file.name}</div>
                      <div className="text-xs text-gray-500">
                        {(file.size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    {/* ── AI Auto‑Fill button appears when file is selected ── */}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAutoFill();
                      }}
                      disabled={isAnalyzing}
                      className="ml-2 gap-2 border-teal-400 text-teal-600 hover:bg-teal-50"
                    >
                      {isAnalyzing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Bot className="w-4 h-4" />
                      )}
                      {isAnalyzing ? "Analyzing…" : "AI Auto‑Fill"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFile(null);
                      }}
                      className="text-gray-500 hover:text-gray-700"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </motion.div>
                ) : (
                  <>
                    <motion.div animate={{ y: drag ? -6 : 0 }}>
                      <div className="w-10 h-10 rounded-xl bg-teal-500/10 mx-auto flex items-center justify-center text-teal-400 mb-2">
                        <Upload className="w-5 h-5" />
                      </div>
                    </motion.div>
                    <p className="font-medium text-gray-700 text-sm">
                      Drag &amp; drop files here, or click to browse
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      PDF, DOCX, XLSX up to 50MB
                    </p>
                  </>
                )}
              </motion.div>
            </Card>

            {/* Details form – reduced internal spacing */}
            <Card className="p-4 space-y-3 !bg-gradient-to-br !from-blue-100 !to-emerald-100 border-gray-200 shadow-lg" style={{ background: 'none' }}>
              <div className="space-y-1.5">
                <Label htmlFor="title" className="text-gray-800 text-sm">Title</Label>
                <Input
                  id="title"
                  name="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter document title"
                  className="bg-white/80 border-gray-300 text-gray-900 placeholder:text-gray-400 focus:border-teal-500 h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="desc" className="text-gray-800 text-sm">Description</Label>
                <Textarea
                  id="desc"
                  name="desc"
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Optional description"
                  className="bg-white/80 border-gray-300 text-gray-900 placeholder:text-gray-400 focus:border-teal-500"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cat" className="text-gray-800 text-sm">Category</Label>
                  <Select
                    value={cat}
                    onValueChange={(v) => setCat(v as Category)}
                  >
                    <SelectTrigger id="cat" className="bg-white/80 border-gray-300 text-gray-900 h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-gray-200 text-gray-800">
                      {(
                        [
                          "Technical",
                          "Finance",
                          "Sales",
                          "HR",
                          "General",
                          "Programs",
                        ] as Category[]
                      ).map((c) => (
                        <SelectItem key={c} value={c} className="hover:bg-teal-50">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {cat === "Programs" && (
                    <div className="space-y-1.5 mt-2">
                      <Label className="text-gray-800 text-sm">Program Type</Label>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant={programType === "ppt" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setProgramType("ppt")}
                          className={programType === "ppt" ? "bg-teal-500 text-white hover:bg-teal-600" : "border-gray-300 text-gray-700 hover:bg-gray-100 h-8 text-xs"}
                        >
                          PPT
                        </Button>
                        <Button
                          type="button"
                          variant={programType === "video" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setProgramType("video")}
                          className={programType === "video" ? "bg-teal-500 text-white hover:bg-teal-600" : "border-gray-300 text-gray-700 hover:bg-gray-100 h-8 text-xs"}
                        >
                          Video
                        </Button>
                        <Button
                          type="button"
                          variant={programType === "doc" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setProgramType("doc")}
                          className={programType === "doc" ? "bg-teal-500 text-white hover:bg-teal-600" : "border-gray-300 text-gray-700 hover:bg-gray-100 h-8 text-xs"}
                        >
                          Document
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* SAP Module classification */}
              <div className="space-y-1.5">
                <Label className="text-gray-800 text-sm">SAP Module</Label>
                <div className="flex flex-wrap gap-2">
                  <Select value={selectedModule} onValueChange={setSelectedModule}>
                    <SelectTrigger className="w-44 bg-white/80 border-gray-300 text-gray-900 h-9">
                      <SelectValue placeholder="Module" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-gray-200 text-gray-800">
                      <SelectItem value="All">None</SelectItem>
                      {SAP_MODULES.map((m) => (
                        <SelectItem key={m.name} value={m.name} className="hover:bg-teal-50">
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedModule !== "All" && (
                    <Select value={selectedActivity} onValueChange={setSelectedActivity}>
                      <SelectTrigger className="w-48 bg-white/80 border-gray-300 text-gray-900 h-9">
                        <SelectValue placeholder="Activity" />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-gray-200 text-gray-800">
                        <SelectItem value="All">All Activities</SelectItem>
                        {availableActivities.map((a) => (
                          <SelectItem key={a.name} value={a.name} className="hover:bg-teal-50">
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {selectedActivity !== "All" && availableSubActivities.length > 0 && (
                    <Select value={selectedSubActivity} onValueChange={setSelectedSubActivity}>
                      <SelectTrigger className="w-52 bg-white/80 border-gray-300 text-gray-900 h-9">
                        <SelectValue placeholder="Sub‑Activity" />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-gray-200 text-gray-800">
                        <SelectItem value="All">All Sub‑Activities</SelectItem>
                        {availableSubActivities.map((s) => (
                          <SelectItem key={s} value={s} className="hover:bg-teal-50">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tagInput" className="text-gray-800 text-sm">
                  Tags{" "}
                  <span className="text-xs text-gray-500">(press Enter)</span>
                </Label>
                <Input
                  id="tagInput"
                  name="tagInput"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={addTag}
                  placeholder="add a tag"
                  className="bg-white/80 border-gray-300 text-gray-900 placeholder:text-gray-400 focus:border-teal-500 h-9"
                />
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => (
                    <Badge key={t} variant="secondary" className="gap-1 pr-1 bg-gray-200 text-gray-700 text-xs">
                      {t}
                      <button
                        type="button"
                        onClick={() => setTags(tags.filter((x) => x !== t))}
                        className="ml-1 hover:text-red-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </Card>

            {uploading && (
              <Card className="p-3 !bg-gradient-to-br !from-blue-100 !to-emerald-100 border-gray-200" style={{ background: 'none' }}>
                <div className="flex items-center gap-3">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="w-5 h-5 border-2 border-teal-500 border-t-transparent rounded-full"
                  />
                  <span className="text-sm font-medium text-gray-800">Uploading…</span>
                </div>
              </Card>
            )}

            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => nav({ to: "/clients" })}
                className="border-gray-600 text-gray-300 hover:bg-gray-800 hover:text-gray-100 h-9"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={uploading || !file || !title.trim()}
                className="ml-auto active:scale-[0.97] bg-teal-500 text-white hover:bg-teal-400 disabled:opacity-50 disabled:cursor-not-allowed h-9"
              >
                <FileUp className="w-4 h-4 mr-2" />
                {uploading ? "Uploading…" : "Upload Document"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </PageTransition>
  );
}