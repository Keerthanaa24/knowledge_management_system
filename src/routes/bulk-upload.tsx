import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    FolderOpen, Upload, FileText, CheckCircle, XCircle,
    Loader2, Search, Bot,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PageTransition } from "@/components/PageTransition";
import { api, getValidToken } from "@/services/api";
import { toast } from "sonner";

// ── Types ────────────────────────────────────────
interface ClientEntry {
    name: string;
    count: number;
}

interface FileEntry {
    relativePath: string;
    file: File;
}

interface UploadingFile extends FileEntry {
    id: string;
    status: "pending" | "uploading" | "done" | "error";
    progress: number;
}

const FloatingParticles = () => (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {Array.from({ length: 20 }).map((_, i) => (
            <motion.div
                key={i}
                className="absolute rounded-full"
                style={{
                    width: `${2 + Math.random() * 4}px`,
                    height: `${2 + Math.random() * 4}px`,
                    left: `${Math.random() * 100}%`,
                    top: `${Math.random() * 100}%`,
                    background: `radial-gradient(circle, rgba(45,212,191,0.7) 0%, transparent 70%)`,
                    boxShadow: "0 0 8px rgba(45,212,191,0.5)",
                }}
                animate={{
                    y: [0, -60, 0],
                    opacity: [0, 1, 0.8, 0],
                    scale: [0.8, 1.3, 1, 0.8],
                }}
                transition={{
                    duration: 4 + Math.random() * 6,
                    repeat: Infinity,
                    delay: Math.random() * 5,
                }}
            />
        ))}
    </div>
);

// @ts-ignore – route will be fully typed after restart
export const Route = createFileRoute("/bulk-upload")({ component: BulkUpload });

const CONCURRENT_ANALYSIS_LIMIT = 5;

function BulkUpload() {
    const navigate = useNavigate();
    const [clients, setClients] = useState<ClientEntry[]>([]);
    const [clientSearch, setClientSearch] = useState("");
    const [selectedClient, setSelectedClient] = useState<string>("");
    const [newClientName, setNewClientName] = useState("");
    const [fileEntries, setFileEntries] = useState<FileEntry[]>([]);
    const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);
    const [isUploading, setIsUploading] = useState(false);
    const [overallProgress, setOverallProgress] = useState(0);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [isAnalyzingAll, setIsAnalyzingAll] = useState(false);
    const [fileMetadataMap, setFileMetadataMap] = useState<Record<string, any>>({});

    const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

    useEffect(() => {
        api.get<ClientEntry[]>("/documents/clients")
            .then(setClients)
            .catch(console.error);
    }, []);

    const filteredClients = clientSearch.trim()
        ? clients.filter(c => c.name.toLowerCase().includes(clientSearch.toLowerCase()))
        : clients;

    const handleFolderSelected = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;
        const entries: FileEntry[] = [];
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const relativePath = (file as any).webkitRelativePath || file.name;
            entries.push({ relativePath, file });
        }
        setFileEntries(entries);
        setUploadingFiles(
            entries.map((fe, idx) => ({
                ...fe,
                id: `file-${idx}`,
                status: "pending" as const,
                progress: 0,
            }))
        );
        setFileMetadataMap({});
    }, []);

    const targetClient = selectedClient === "__new__" ? newClientName.trim() : selectedClient;

    const analyzeAllFiles = async () => {
        if (fileEntries.length === 0) {
            toast.error("No files selected");
            return;
        }
        setIsAnalyzingAll(true);
        const newMap: Record<string, any> = {};
        const token = await getValidToken();
        if (!token) {
            toast.error("Authentication required");
            setIsAnalyzingAll(false);
            return;
        }

        const entries = [...fileEntries];
        for (let i = 0; i < entries.length; i += CONCURRENT_ANALYSIS_LIMIT) {
            const batch = entries.slice(i, i + CONCURRENT_ANALYSIS_LIMIT);
            const batchPromises = batch.map(async (entry) => {
                try {
                    const formData = new FormData();
                    formData.append("file", entry.file);
                    const response = await fetch(`${API_BASE}/documents/analyze`, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${token}` },
                        body: formData,
                    });
                    if (response.ok) {
                        const metadata = await response.json();
                        newMap[entry.relativePath] = metadata;
                    }
                } catch (err) {
                    console.warn(`Analysis failed for ${entry.relativePath}`);
                }
            });
            await Promise.allSettled(batchPromises);
        }

        setFileMetadataMap(newMap);
        toast.success(`AI analysis complete for ${Object.keys(newMap).length} files`);
        setIsAnalyzingAll(false);
    };

    const createFolders = useCallback(async () => {
        if (!targetClient) return false;

        const folderPaths = new Set<string>();
        for (const entry of fileEntries) {
            const parts = entry.relativePath.split("/");
            parts.pop();
            if (parts.length === 0) continue;
            let currentPath = "";
            for (const part of parts) {
                currentPath = currentPath ? `${currentPath}/${part}` : part;
                folderPaths.add(currentPath);
            }
        }
        if (folderPaths.size === 0) return true;

        const foldersPayload = Array.from(folderPaths).map(folderPath => {
            const parts = folderPath.split("/");
            const name = parts[parts.length - 1];

            let parentPath: string;
            if (parts.length === 1) {
                parentPath = targetClient;
            } else {
                const parentRelative = parts.slice(0, -1).join("/");
                parentPath = `${targetClient}/${parentRelative}`;
            }
            return { name, parent_path: parentPath };
        });

        if (selectedClient === "__new__") {
            await api.post("/folders/", { name: targetClient });
        }

        await api.post("/folders/bulk/", {
            client_name: targetClient,
            folders: foldersPayload,
        });
        return true;
    }, [fileEntries, targetClient, selectedClient]);

    const uploadFileWithProgress = async (uploadingFile: UploadingFile): Promise<void> => {
        const token = await getValidToken();
        if (!token) {
            return Promise.reject(new Error("Not authenticated"));
        }

        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            const formData = new FormData();
            formData.append("file", uploadingFile.file);

            const metadata = fileMetadataMap[uploadingFile.relativePath];
            if (metadata) {
                formData.append("title", metadata.title || uploadingFile.file.name);
                formData.append("description", metadata.description || "");
                formData.append("category", metadata.category || "General");
                formData.append("tags", metadata.tags || "");
                if (metadata.module) formData.append("module", metadata.module);
                if (metadata.activity) formData.append("activity", metadata.activity);
                if (metadata.subActivity) formData.append("subActivity", metadata.subActivity);
            } else {
                formData.append("title", uploadingFile.file.name);
                formData.append("description", "");
                formData.append("category", "General");
                formData.append("tags", "");
            }

            formData.append("client", targetClient);

            const parts = uploadingFile.relativePath.split("/");
            parts.pop();
            const subFolder = parts.length > 0 ? parts.join("/") : undefined;
            if (subFolder) {
                formData.append("subFolder", subFolder);
            }

            xhr.upload.onprogress = (event) => {
                if (event.lengthComputable) {
                    const percent = Math.round((event.loaded / event.total) * 100);
                    setUploadingFiles(prev =>
                        prev.map(uf => uf.id === uploadingFile.id ? { ...uf, progress: percent } : uf)
                    );
                }
            };

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    setUploadingFiles(prev =>
                        prev.map(uf => uf.id === uploadingFile.id ? { ...uf, status: "done", progress: 100 } : uf)
                    );
                    resolve();
                } else {
                    setUploadingFiles(prev =>
                        prev.map(uf => uf.id === uploadingFile.id ? { ...uf, status: "error" } : uf)
                    );
                    reject(new Error(xhr.statusText));
                }
            };

            xhr.onerror = () => {
                setUploadingFiles(prev =>
                    prev.map(uf => uf.id === uploadingFile.id ? { ...uf, status: "error" } : uf)
                );
                reject(new Error("Network error"));
            };

            xhr.open("POST", `${API_BASE}/documents/`);
            xhr.setRequestHeader("Authorization", `Bearer ${token}`);
            xhr.send(formData);
        });
    };

    const startUpload = async () => {
        if (!targetClient) { toast.error("Please select or enter a client name"); return; }
        if (fileEntries.length === 0) { toast.error("No files selected"); return; }

        setIsUploading(true);
        setOverallProgress(0);

        try {
            const foldersCreated = await createFolders();
            if (!foldersCreated) { toast.error("Failed to create folder structure"); setIsUploading(false); return; }

            const CONCURRENCY = 1;
            const filesToUpload = [...uploadingFiles];
            let completedCount = 0;
            const total = filesToUpload.length;

            setUploadingFiles(prev => prev.map(f => ({ ...f, status: "pending" as const, progress: 0 })));

            const uploadNext = async () => {
                const pending = filesToUpload.filter(f => f.status === "pending");
                for (const file of pending) {
                    file.status = "uploading";
                    try {
                        await uploadFileWithProgress(file);
                        completedCount++;
                        setOverallProgress(Math.round((completedCount / total) * 100));
                    } catch (e) {
                        completedCount++;
                        setOverallProgress(Math.round((completedCount / total) * 100));
                    }
                }
            };

            const workers = Array.from({ length: CONCURRENCY }, () => uploadNext());
            await Promise.all(workers);

            toast.success(`Upload complete – ${completedCount} files uploaded`);
            setIsUploading(false);

            setTimeout(() => {
                navigate({ to: "/clients", search: { client: targetClient } } as any);
            }, 1500);
        } catch (error) {
            toast.error("Upload failed");
            setIsUploading(false);
        }
    };

    return (
        <PageTransition>
            <div className="min-h-screen bg-gray-950 relative overflow-hidden">
                {/* Ambient light fields */}
                <div className="absolute -top-40 left-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-[140px] pointer-events-none" />
                <div className="absolute top-1/2 right-10 w-[450px] h-[450px] bg-fuchsia-500/5 rounded-full blur-[160px] pointer-events-none" />
                <FloatingParticles />

                <div className="max-w-7xl mx-auto space-y-8 px-4 py-10 relative z-10">
                    {/* Title */}
                    <motion.div
                        initial={{ opacity: 0, y: -20, filter: "blur(4px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        transition={{ duration: 0.6, type: "spring", stiffness: 120 }}
                        className="flex items-center gap-3"
                    >
                        <motion.div
                            animate={{ rotate: [0, 8, -8, 0] }}
                            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                        >
                            <Upload className="w-8 h-8 text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.8)]" />
                        </motion.div>
                        <h1 className="text-2xl font-extrabold bg-gradient-to-r from-teal-300 via-cyan-200 to-fuchsia-300 bg-clip-text text-transparent">
                            Bulk Upload
                        </h1>
                    </motion.div>

                    {/* Two‑column layout */}
                    <div className="grid lg:grid-cols-2 gap-6">
                        {/* Left column – target client */}
                        <motion.div
                            initial={{ opacity: 0, y: 40 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, delay: 0.1 }}
                        >
                            <Card className="p-6 bg-gradient-to-br from-[#0d192b] via-[#0b1a33] to-[#0f1b3a] backdrop-blur-xl border border-teal-500/30 shadow-2xl h-full group hover:border-teal-400/60 hover:shadow-teal-500/10 transition-all duration-500">
                                <Label className="text-transparent bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text font-bold text-lg mb-3 block">
                                    Target Client Folder
                                </Label>
                                <p className="text-slate-400 text-sm mb-4 font-medium">
                                    Choose an existing client folder or create a new one.
                                </p>
                                {/* Search input */}
                                <div className="relative mb-4">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-400" />
                                    <Input
                                        value={clientSearch}
                                        onChange={(e) => setClientSearch(e.target.value)}
                                        placeholder="Search existing clients…"
                                        className="pl-10 bg-slate-800/80 border-slate-700 text-white placeholder:text-slate-400 font-semibold focus:border-teal-400 focus:ring-teal-400/20 transition-all"
                                    />
                                </div>
                                {/* Client list */}
                                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-700/50 bg-slate-800/60 backdrop-blur-sm mb-4 custom-scrollbar">
                                    {filteredClients.length === 0 ? (
                                        <div className="p-3 text-sm text-slate-500 text-center font-medium">No clients found</div>
                                    ) : (
                                        filteredClients.map(c => (
                                            <button
                                                key={c.name}
                                                type="button"
                                                onClick={() => { setSelectedClient(c.name); setNewClientName(""); setClientSearch(""); }}
                                                className={`w-full text-left px-4 py-3 text-base font-bold transition-all duration-200 flex items-center justify-between ${selectedClient === c.name
                                                        ? "bg-teal-500/30 border-l-4 border-teal-400 text-teal-200 shadow-lg shadow-teal-500/10"
                                                        : "bg-transparent hover:bg-teal-500/10 border-l-4 border-transparent text-slate-300"
                                                    }`}
                                            >
                                                <span className="bg-gradient-to-r from-yellow-300 via-teal-200 to-cyan-200 bg-clip-text text-transparent">
                                                    {c.name}
                                                </span>
                                                <span className="text-xs text-slate-500 font-normal ml-2">{c.count} docs</span>
                                            </button>
                                        ))
                                    )}
                                </div>
                                {/* Divider */}
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-600 to-transparent" />
                                    <span className="text-xs font-medium text-slate-500">or</span>
                                    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-600 to-transparent" />
                                </div>
                                {/* New Client input */}
                                <div className="flex items-center gap-3">
                                    <Input
                                        value={newClientName}
                                        onChange={(e) => { setNewClientName(e.target.value); setSelectedClient("__new__"); }}
                                        placeholder="Type a new client name"
                                        className="flex-1 bg-slate-800/80 border-slate-700 text-white placeholder:text-slate-400 font-semibold focus:border-teal-400 transition-all"
                                        onFocus={() => setSelectedClient("__new__")}
                                    />
                                    {selectedClient === "__new__" && (
                                        <Badge className="bg-teal-500/20 text-teal-300 border-teal-500/30">New</Badge>
                                    )}
                                </div>
                            </Card>
                        </motion.div>

                        {/* Right column – folder selector */}
                        <motion.div
                            initial={{ opacity: 0, y: 40 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, delay: 0.2 }}
                        >
                            <Card className="p-6 bg-gradient-to-br from-[#0d192b] via-[#0b1a33] to-[#0f1b3a] backdrop-blur-xl border border-teal-500/30 shadow-2xl text-center h-full flex flex-col justify-center group hover:border-teal-400/60 transition-all duration-500">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    // @ts-ignore - webkitdirectory is supported in Chrome/Edge
                                    webkitdirectory=""
                                    multiple
                                    onChange={handleFolderSelected}
                                    className="hidden"
                                    id="folderInput"
                                />
                                <label htmlFor="folderInput" className="cursor-pointer">
                                    <motion.div
                                        whileHover={{ scale: 1.02, boxShadow: "0 0 30px rgba(45,212,191,0.2)" }}
                                        whileTap={{ scale: 0.98 }}
                                        className="border-2 border-dashed border-teal-500/40 rounded-2xl p-8 hover:border-teal-400/70 transition-all duration-300 bg-gradient-to-br from-teal-500/5 to-transparent"
                                    >
                                        <motion.div
                                            animate={{ y: [0, -6, 0] }}
                                            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                                        >
                                            <FolderOpen className="w-16 h-16 mx-auto text-yellow-400 mb-4 drop-shadow-[0_0_10px_rgba(250,204,21,0.6)]" fill="currentColor" strokeWidth={0} />
                                        </motion.div>
                                        <p className="text-teal-200 font-bold text-lg">
                                            {fileEntries.length > 0
                                                ? `${fileEntries.length} files selected`
                                                : "Click to select a folder from your computer"}
                                        </p>
                                        <p className="text-slate-400 text-sm mt-2 font-medium">
                                            All files and subfolders will be uploaded with their structure preserved.
                                        </p>
                                    </motion.div>
                                </label>
                            </Card>
                        </motion.div>
                    </div>

                    {/* File List with Progress */}
                    <AnimatePresence>
                        {uploadingFiles.length > 0 && (
                            <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.5 }}
                            >
                                <Card className="p-6 bg-gradient-to-br from-[#0d192b] via-[#0b1a33] to-[#0f1b3a] backdrop-blur-xl border border-teal-500/30 shadow-2xl">
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-transparent bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text font-bold text-lg">
                                            Files ({uploadingFiles.length})
                                        </h3>
                                        <Button
                                            type="button"
                                            onClick={analyzeAllFiles}
                                            disabled={isAnalyzingAll || isUploading}
                                            className="bg-gradient-to-r from-yellow-400 to-orange-500 hover:from-yellow-300 hover:to-orange-400 text-gray-900 font-bold px-6 py-2.5 rounded-lg shadow-lg shadow-yellow-500/30 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                        >
                                            {isAnalyzingAll ? (
                                                <Loader2 className="w-5 h-5 animate-spin" />
                                            ) : (
                                                <Bot className="w-5 h-5" />
                                            )}
                                            {isAnalyzingAll ? "Analyzing…" : "AI Analyze All"}
                                        </Button>
                                    </div>
                                    <div className="space-y-3 max-h-96 overflow-y-auto custom-scrollbar">
                                        {uploadingFiles.map((uf, idx) => {
                                            const meta = fileMetadataMap[uf.relativePath];
                                            const hasMeta = !!meta;

                                            return (
                                                <motion.div
                                                    key={uf.id}
                                                    initial={{ opacity: 0, x: -20 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    transition={{ delay: idx * 0.03 }}
                                                    className="flex items-start gap-4 py-3 px-4 bg-slate-900/80 backdrop-blur-sm rounded-xl border border-white/[0.05] hover:border-teal-500/30 transition-all duration-300 shadow-sm hover:shadow-teal-500/5"
                                                >
                                                    {/* Status icon */}
                                                    {uf.status === "done" ? (
                                                        <CheckCircle className="w-6 h-6 text-green-400 shrink-0 mt-0.5 drop-shadow-[0_0_4px_rgba(74,222,128,0.5)]" />
                                                    ) : uf.status === "error" ? (
                                                        <XCircle className="w-6 h-6 text-red-400 shrink-0 mt-0.5 drop-shadow-[0_0_4px_rgba(248,113,113,0.5)]" />
                                                    ) : uf.status === "uploading" ? (
                                                        <Loader2 className="w-6 h-6 text-teal-400 animate-spin shrink-0 mt-0.5" />
                                                    ) : (
                                                        <FileText className="w-6 h-6 text-slate-400 shrink-0 mt-0.5" />
                                                    )}

                                                    <div className="flex-1 min-w-0 space-y-1.5">
                                                        <p className="text-sm font-semibold text-white truncate">
                                                            {uf.relativePath}
                                                        </p>

                                                        {hasMeta && (
                                                            <div className="text-sm font-semibold text-teal-200 space-y-1 bg-gradient-to-r from-teal-500/20 to-cyan-500/10 p-2 rounded-md border border-teal-500/20">
                                                                <p>
                                                                    <span className="text-teal-400">Title:</span> {meta.title || "—"}
                                                                </p>
                                                                {meta.description && (
                                                                    <p>
                                                                        <span className="text-teal-400">Desc:</span> {meta.description}
                                                                    </p>
                                                                )}
                                                                {meta.module && (
                                                                    <p>
                                                                        <span className="text-teal-400">Module:</span> {meta.module}
                                                                        {meta.activity ? ` / ${meta.activity}` : ""}
                                                                        {meta.subActivity ? ` / ${meta.subActivity}` : ""}
                                                                    </p>
                                                                )}
                                                                {meta.tags && (
                                                                    <p>
                                                                        <span className="text-teal-400">Tags:</span> {meta.tags}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        )}

                                                        {uf.status === "uploading" && (
                                                            <motion.div
                                                                initial={{ opacity: 0 }}
                                                                animate={{ opacity: 1 }}
                                                                className="mt-1"
                                                            >
                                                                <Progress value={uf.progress} className="h-2" />
                                                            </motion.div>
                                                        )}
                                                    </div>

                                                    <div className="shrink-0">
                                                        {uf.status === "done" && (
                                                            <Badge className="bg-green-500/20 text-green-300 border-green-500/30">
                                                                Done
                                                            </Badge>
                                                        )}
                                                        {uf.status === "error" && (
                                                            <Badge className="bg-red-500/20 text-red-300 border-red-500/30">
                                                                Error
                                                            </Badge>
                                                        )}
                                                        {uf.status === "uploading" && (
                                                            <span className="text-xs text-teal-400 font-mono">
                                                                {uf.progress}%
                                                            </span>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            );
                                        })}
                                    </div>
                                    {isUploading && (
                                        <motion.div
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            className="mt-5"
                                        >
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="text-sm text-teal-300 font-bold">Overall Progress</span>
                                                <span className="text-sm text-teal-400 font-mono">{overallProgress}%</span>
                                            </div>
                                            <Progress value={overallProgress} className="h-3" />
                                        </motion.div>
                                    )}
                                </Card>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Action Buttons */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.4 }}
                        className="flex justify-end gap-4 items-center"
                    >
                        <Button
                            variant="outline"
                            onClick={() => navigate({ to: "/clients" } as any)}
                            className="border-red-500/40 text-red-400 hover:bg-red-500/10 hover:text-red-300 font-bold px-6"
                        >
                            Cancel
                        </Button>
                        <div className="flex flex-col items-end gap-1">
                            <Button
                                onClick={startUpload}
                                disabled={isUploading || fileEntries.length === 0 || !targetClient}
                                className="relative overflow-hidden bg-gradient-to-r from-teal-600 to-cyan-500 hover:from-teal-500 hover:to-cyan-400 text-white font-bold px-8 disabled:opacity-50 transition-all duration-300 shadow-xl shadow-teal-500/20 hover:shadow-teal-500/40 active:scale-[0.97]"
                            >
                                {isUploading ? (
                                    <>
                                        <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Uploading…
                                    </>
                                ) : (
                                    <>
                                        <Upload className="w-5 h-5 mr-2" /> Start Bulk Upload
                                    </>
                                )}
                            </Button>
                            {!targetClient && fileEntries.length > 0 && (
                                <span className="text-xs text-red-400 font-medium">
                                    Select a client to enable upload
                                </span>
                            )}
                        </div>
                    </motion.div>
                </div>
            </div>
            <style>{`
                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: rgba(15, 23, 42, 0.8); border-radius: 4px; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: linear-gradient(to bottom, #2dd4bf, #0e7490); border-radius: 4px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: linear-gradient(to bottom, #5eead4, #0ea5e9); }
            `}</style>
        </PageTransition>
    );
}