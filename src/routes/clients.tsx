"use client";

import { api } from "@/services/api";
import {
    createFileRoute,
    Link,
    useNavigate,
    useRouterState,
    useSearch,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from "@/components/ui/hover-card";
import {
    Folder,
    FolderOpen,
    FileText,
    Grid3x3,
    List as ListIcon,
    Search,
    FileSearch,
    Bot,
    ChevronDown,
    PlusCircle,
    Upload,
    X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PageTransition } from "@/components/PageTransition";
import {
    mockDocs,
    SAP_MODULES,
    type Document,
    type Category,
} from "@/services/mock-documents";
import { DocIcon, categoryColor } from "@/components/DocIcon";
import { format, formatDistanceToNow } from "date-fns";

// ---------- Types ----------
interface ClientEntry {
    name: string;
    count: number;
}

interface TreeNode {
    name: string;
    children: TreeNode[];
}

// ---------- Route ----------
export const Route = createFileRoute("/clients")({ component: ClientsPage });

// Instant fallback tree – shown immediately before real data arrives
const FALLBACK_TREE: TreeNode[] = [
    {
        name: "BBT",
        children: [
            { name: "Network Security", children: [] },
            { name: "Finance", children: [] },
            { name: "HR", children: [] },
            { name: "Sales Proposals", children: [] },
            { name: "Programs", children: [] },
            { name: "General", children: [] },
        ],
    },
    {
        name: "Nordia",
        children: [],
    },
];

// ── Recursive helper: deep‑filter a tree by name (case‑insensitive) ──
function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
    if (!query.trim()) return nodes; // no filter → show all
    const q = query.toLowerCase();
    const result: TreeNode[] = [];

    for (const node of nodes) {
        const nameMatch = node.name.toLowerCase().includes(q);
        const filteredChildren = filterTree(node.children, q);

        if (nameMatch || filteredChildren.length > 0) {
            result.push({
                name: node.name,
                children: nameMatch ? node.children : filteredChildren,
            });
        }
    }
    return result;
}

// ==================== Main Page ====================
function ClientsPage() {
    const navigate = useNavigate();

    // Read search params to auto‑select a client after bulk upload
    const search = useSearch({ from: "/clients" }) as { client?: string };
    const routeClient = search?.client;

    const [docClients, setDocClients] = useState<ClientEntry[]>([]);
    const [selectedClient, setSelectedClient] = useState<string | null>(null);
    const [sidebarWidth, setSidebarWidth] = useState(256);
    const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
    const [folderTree, setFolderTree] = useState<TreeNode[]>(FALLBACK_TREE);
    const [selectedFolderPath, setSelectedFolderPath] = useState<string[] | null>(null);

    // ── Folder search state ──
    const [folderSearch, setFolderSearch] = useState("");

    // Detect route changes (e.g., return from bulk upload) to refetch the tree
    const locationPathname = useRouterState({ select: (s) => s.location.pathname });

    // Fetch real data on mount and whenever the route path changes
    useEffect(() => {
        mockDocs.listClients().then(setDocClients);
        api.get<any[]>("/folders/")
            .then(data => {
                const convert = (nodes: any[]): TreeNode[] =>
                    nodes.map(n => ({
                        name: n.name,
                        children: convert(n.children || []),
                    }));
                setFolderTree(convert(data));
            })
            .catch(() => { });
    }, [locationPathname]);

    // Auto‑select and expand the client passed in the URL (after bulk upload)
    useEffect(() => {
        if (routeClient) {
            setSelectedClient(routeClient);
            setExpandedNodes((prev) => new Set([...prev, routeClient]));
        }
    }, [routeClient]);

    // ── Filtered tree (only when search is active) ──
    const displayTree = useMemo(() => {
        if (!folderSearch.trim()) return folderTree;
        return filterTree(folderTree, folderSearch);
    }, [folderTree, folderSearch]);

    const clients = useMemo(() => {
        // Build client list from the currently displayed tree (already filtered by search)
        const treeNames = displayTree.map(n => n.name);
        const docCountMap = new Map(docClients.map(c => [c.name, c.count]));

        const merged: ClientEntry[] = treeNames.map(name => ({
            name,
            count: docCountMap.get(name) || 0,
        }));

        // When search is empty, also show clients that have documents but no folders
        if (!folderSearch.trim()) {
            const treeNameSet = new Set(treeNames);
            const docOnly = docClients.filter(c => !treeNameSet.has(c.name));
            merged.push(...docOnly);
        }

        // Sort: Nordia first, then alphabetically
        const nordia = merged.find(c => c.name === "Nordia");
        const others = merged
            .filter(c => c.name !== "Nordia")
            .sort((a, b) => a.name.localeCompare(b.name));
        return nordia ? [nordia, ...others] : others;
    }, [docClients, displayTree, folderSearch]);

    useEffect(() => {
        if (clients.length > 0 && !selectedClient) {
            const nordia = clients.find((c) => c.name === "Nordia");
            setSelectedClient(nordia ? nordia.name : clients[0].name);
        }
    }, [clients, selectedClient]);

    const toggleExpand = (nodeId: string) => {
        setExpandedNodes((prev) => {
            const next = new Set(prev);
            if (next.has(nodeId)) next.delete(nodeId);
            else next.add(nodeId);
            return next;
        });
    };

    const getClientFolderNodes = (clientName: string): TreeNode[] => {
        const clientNode = displayTree.find((n) => n.name === clientName);
        return clientNode ? clientNode.children : [];
    };

    const addChildFolder = async (parentPath: string, folderName: string) => {
        const payload: any = { name: folderName };
        if (parentPath) {
            payload.parent_path = parentPath;
        }
        await api.post("/folders/", payload); // trailing slash
        const data = await api.get<any[]>("/folders/");
        const convert = (nodes: any[]): TreeNode[] =>
            nodes.map((n) => ({ name: n.name, children: convert(n.children || []) }));
        setFolderTree(convert(data));
    };

    const handleSelect = (clientName: string, folderPath: string[]) => {
        setSelectedClient(clientName);
        setSelectedFolderPath(folderPath.length > 0 ? folderPath : null);
    };

    return (
        <PageTransition>
            <div className="h-[calc(100vh-4rem)] flex gap-0 bg-gray-950">
                {/* ---- Left Sidebar (Tree) ---- */}
                <div
                    className="flex-shrink-0 border-r border-gray-800 bg-gray-900/80 backdrop-blur-sm flex flex-col shadow-2xl"
                    style={{ width: sidebarWidth }}
                >
                    {/* ── Folder Search Bar ── */}
                    <div className="p-3 border-b border-gray-800">
                        <div className="relative">
                            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <Input
                                value={folderSearch}
                                onChange={(e) => setFolderSearch(e.target.value)}
                                placeholder="Search folders…"
                                className="pl-8 pr-8 h-8 text-sm bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 focus:border-teal-500 rounded-lg"
                            />
                            {folderSearch && (
                                <button
                                    onClick={() => setFolderSearch("")}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-gray-700 text-gray-400 hover:text-gray-200 transition-colors"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    </div>
                    <div className="p-3 border-b border-gray-800 flex items-center justify-between">
                        <span className="text-sm font-semibold text-teal-300 uppercase tracking-wider">
                            Folders
                        </span>
                        <NewFolderDialog onCreated={(name) => addChildFolder("", name)} />
                    </div>
                    {/* Dedicated Bulk Upload button */}
                    <div className="px-3 pb-3 border-b border-gray-800 flex justify-center">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate({ to: "/bulk-upload" } as any)}
                            className="text-teal-300 hover:text-teal-200 hover:bg-teal-500/10 transition-all duration-300 text-sm font-bold"
                        >
                            <Upload className="w-4 h-4 mr-2" />
                            Bulk Upload
                        </Button>
                    </div>

                    <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-700">
                        {clients.map((client) => (
                            <FolderNode
                                key={client.name}
                                name={client.name}
                                docCount={client.count}
                                nodeId={client.name}
                                depth={0}
                                isClient={true}
                                isExpanded={expandedNodes.has(client.name)}
                                isSelected={
                                    selectedClient === client.name &&
                                    (!selectedFolderPath || selectedFolderPath.length === 0)
                                }
                                onToggle={() => toggleExpand(client.name)}
                                onSelect={() => handleSelect(client.name, [])}
                                onAddSubFolder={(folderName) =>
                                    addChildFolder(client.name, folderName)
                                }
                                getChildren={() => getClientFolderNodes(client.name)}
                                selectedFolderPath={selectedFolderPath}
                                onFolderSelect={(path) => handleSelect(client.name, path)}
                                expandedNodes={expandedNodes}
                                onToggleFolder={(id) => toggleExpand(id)}
                                onAddNestedFolder={(parentId, name) =>
                                    addChildFolder(parentId, name)
                                }
                            />
                        ))}
                    </div>
                </div>

                {/* Drag handle (unchanged) */}
                <div
                    className="w-1 cursor-col-resize bg-gray-800 hover:bg-teal-500 transition-colors relative group"
                    onMouseDown={(e) => {
                        e.preventDefault();
                        const startX = e.clientX;
                        const startWidth = sidebarWidth;
                        const onMouseMove = (ev: MouseEvent) => {
                            const newWidth = Math.max(
                                180,
                                Math.min(500, startWidth + ev.clientX - startX)
                            );
                            setSidebarWidth(newWidth);
                        };
                        const onMouseUp = () => {
                            document.removeEventListener("mousemove", onMouseMove);
                            document.removeEventListener("mouseup", onMouseUp);
                        };
                        document.addEventListener("mousemove", onMouseMove);
                        document.addEventListener("mouseup", onMouseUp);
                    }}
                >
                    <div className="absolute inset-y-0 left-1/2 w-0.5 bg-gradient-to-b from-teal-400/0 via-teal-400/60 to-teal-400/0 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                {/* ---- Right Main Content ---- */}
                <div className="flex-1 overflow-y-auto p-6 bg-gray-950">
                    {selectedClient ? (
                        <ClientDocsPanel
                            clientName={selectedClient}
                            subFolder={
                                selectedFolderPath && selectedFolderPath.length > 0
                                    ? selectedFolderPath.join("/")
                                    : undefined
                            }
                        />
                    ) : (
                        <div className="h-full flex items-center justify-center text-gray-400">
                            <motion.p
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.2 }}
                            >
                                Select a folder to view documents
                            </motion.p>
                        </div>
                    )}
                </div>
            </div>
        </PageTransition>
    );
}

// ==================== Recursive Folder Node Component ====================
function FolderNode({
    name,
    docCount,
    nodeId,
    depth,
    isClient,
    isExpanded,
    isSelected,
    onToggle,
    onSelect,
    onAddSubFolder,
    getChildren,
    selectedFolderPath,
    onFolderSelect,
    expandedNodes,
    onToggleFolder,
    onAddNestedFolder,
}: {
    name: string;
    docCount?: number;
    nodeId: string;
    depth: number;
    isClient?: boolean;
    isExpanded: boolean;
    isSelected: boolean;
    onToggle: () => void;
    onSelect: () => void;
    onAddSubFolder: (folderName: string) => void;
    getChildren: () => TreeNode[];
    selectedFolderPath: string[] | null;
    onFolderSelect: (path: string[]) => void;
    expandedNodes: Set<string>;
    onToggleFolder: (nodeId: string) => void;
    onAddNestedFolder: (parentId: string, name: string) => void;
}) {
    const children = getChildren();
    const paddingLeft = 4 + depth * 16;

    // ── Compute the correct full path when a non‑client folder is clicked ──
    const handleFolderClick = () => {
        if (isClient) {
            onSelect(); // client root → empty path
        } else {
            // nodeId is something like "sample/AI_Resonance/static"
            const parts = nodeId.split("/");
            // remove the client name (first segment)
            const folderPath = parts.slice(1);
            onFolderSelect(folderPath);
        }
    };

    // ── Determine if THIS non‑client folder is the currently selected one ──
    const isFolderSelected = !isClient && selectedFolderPath !== null &&
        JSON.stringify(selectedFolderPath) === JSON.stringify(nodeId.split("/").slice(1));

    return (
        <motion.div layout>
            <motion.div
                className={`flex items-center gap-2 px-4 py-2.5 text-left transition-all duration-200 cursor-pointer group
          ${isClient
                        ? isSelected
                            ? "bg-gradient-to-r from-teal-500/20 to-transparent border-l-4 border-teal-400 shadow-lg shadow-teal-500/10"
                            : "border-l-4 border-transparent hover:bg-gray-800/60"
                        : isFolderSelected
                            ? "bg-gradient-to-r from-teal-500/20 to-transparent border-l-4 border-teal-400 shadow-lg shadow-teal-500/10"
                            : "border-l-4 border-transparent hover:bg-gray-800/60"
                    }`}
                style={{ paddingLeft: `${paddingLeft}px` }}
                onClick={handleFolderClick}
                whileHover={{ scale: 1.01, transition: { duration: 0.15 } }}
                whileTap={{ scale: 0.8 }}
            >
                {children.length > 0 || isClient ? (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggle();
                        }}
                        className="p-0.5 rounded hover:bg-gray-700/50 transition-colors"
                    >
                        <motion.div
                            animate={{ rotate: isExpanded ? 90 : 0 }}
                            transition={{ duration: 0.2, ease: "easeInOut" }}
                        >
                            <ChevronDown className="w-4 h-4 text-teal-400" />
                        </motion.div>
                    </button>
                ) : (
                    <span className="w-5" />
                )}
                <motion.div
                    whileTap={{ scale: 0.8 }}
                    transition={{ type: "spring", stiffness: 400, damping: 10 }}
                >
                    <FolderOpen
                        className="w-5 h-5 text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.5)] shrink-0"
                        fill="currentColor"
                        strokeWidth={0}
                    />
                </motion.div>
                <div className="flex-1 min-w-0">
                    <div className="text-sm truncate font-medium text-gray-200 group-hover:text-white transition-colors">
                        {name}
                    </div>
                    {docCount !== undefined && (
                        <div className="text-xs text-gray-500 font-mono">{docCount} docs</div>
                    )}
                </div>
                <motion.div
                    whileHover={{ scale: 1.2, rotate: 90 }}
                    transition={{ type: "spring", stiffness: 400 }}
                >
                    <AddSubFolderDialog
                        parentName={name}
                        onCreated={(folderName) => onAddSubFolder(folderName)}
                    />
                </motion.div>
            </motion.div>

            <AnimatePresence>
                {isExpanded && children.length > 0 && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: "easeInOut" }}
                        className="overflow-hidden"
                    >
                        {children.map((child) => {
                            const childNodeId = `${nodeId}/${child.name}`;
                            const childIsExpanded = expandedNodes.has(childNodeId);

                            return (
                                <FolderNode
                                    key={childNodeId}
                                    name={child.name}
                                    nodeId={childNodeId}
                                    depth={depth + 1}
                                    isClient={false}
                                    isExpanded={childIsExpanded}
                                    isSelected={false} // client nodes only use isSelected for the root
                                    onToggle={() => onToggleFolder(childNodeId)}
                                    onSelect={() => { }} // not used for non‑client nodes
                                    onAddSubFolder={(folderName) =>
                                        onAddNestedFolder(childNodeId, folderName)
                                    }
                                    getChildren={() => child.children}
                                    selectedFolderPath={selectedFolderPath}
                                    onFolderSelect={onFolderSelect}  // pass through directly
                                    expandedNodes={expandedNodes}
                                    onToggleFolder={onToggleFolder}
                                    onAddNestedFolder={onAddNestedFolder}
                                />
                            );
                        })}
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}

// ==================== Add Sub‑Folder Dialog ====================
function AddSubFolderDialog({
    parentName,
    onCreated,
}: {
    parentName: string;
    onCreated: (name: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const handleCreate = () => {
        const trimmed = name.trim();
        if (!trimmed) return;
        onCreated(trimmed);
        setName("");
        setOpen(false);
    };
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button
                    className="ml-auto p-0.5 rounded hover:bg-gray-700 text-gray-400 hover:text-teal-400 transition-colors"
                    onClick={(e) => e.stopPropagation()}
                >
                    <PlusCircle className="w-4 h-4" />
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-sm bg-white border-gray-200 text-gray-800">
                <DialogHeader>
                    <DialogTitle className="text-teal-600">New Sub‑Folder in {parentName}</DialogTitle>
                </DialogHeader>
                <div className="space-y-2">
                    <Label className="text-gray-500">Folder Name</Label>
                    <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Reports"
                        className="bg-gray-50 border-gray-200 text-gray-800 placeholder:text-gray-400 focus:border-teal-500"
                        onKeyDown={(e) => {
                            if (e.key === "Enter") handleCreate();
                        }}
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" className="border-gray-200 text-gray-600 hover:bg-gray-50" onClick={() => setOpen(false)}>
                        Cancel
                    </Button>
                    <Button onClick={handleCreate} className="bg-teal-600 hover:bg-teal-500 text-white">Create</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ==================== New Folder (top‑level client) ====================
function NewFolderDialog({
    onCreated,
}: {
    onCreated: (name: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const handleCreate = () => {
        const trimmed = name.trim();
        if (!trimmed) return;
        onCreated(trimmed);
        setName("");
        setOpen(false);
    };
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button className="flex items-center gap-1 text-xs text-gray-400 hover:text-teal-400 transition-colors">
                    <PlusCircle className="w-4 h-4" />
                    New Folder
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-sm bg-white border-gray-200 text-gray-800">
                <DialogHeader>
                    <DialogTitle className="text-teal-600">Create New Folder</DialogTitle>
                </DialogHeader>
                <div className="space-y-2">
                    <Label className="text-gray-500">Folder Name</Label>
                    <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. New Client"
                        className="bg-gray-50 border-gray-200 text-gray-800 placeholder:text-gray-400 focus:border-teal-500"
                        onKeyDown={(e) => {
                            if (e.key === "Enter") handleCreate();
                        }}
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" className="border-gray-200 text-gray-600 hover:bg-gray-50" onClick={() => setOpen(false)}>
                        Cancel
                    </Button>
                    <Button onClick={handleCreate} className="bg-teal-600 hover:bg-teal-500 text-white">Create</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// ==================== ClientDocsPanel ====================
function useDebounce<T>(v: T, ms = 300) {
    const [d, setD] = useState(v);
    useEffect(() => {
        const t = setTimeout(() => setD(v), ms);
        return () => clearTimeout(t);
    }, [v, ms]);
    return d;
}

function ClientDocsPanel({
    clientName,
    subFolder,
}: {
    clientName: string;
    subFolder?: string;
}) {
    const navigate = useNavigate();
    const [q, setQ] = useState("");
    const [cat, setCat] = useState<Category | "All">("All");
    const [view, setView] = useState<"grid" | "list">("list");
    const [page, setPage] = useState(1);
    const perPage = 8;

    const [selectedModule, setSelectedModule] = useState<string>("All");
    const [selectedActivity, setSelectedActivity] = useState<string>("All");
    const [selectedSubActivity, setSelectedSubActivity] = useState<string>("All");

    const dq = useDebounce(q, 300);

    const formatIST = (isoString: string | null | undefined) => {
        if (!isoString) return "N/A";
        const date = new Date(isoString);
        return new Intl.DateTimeFormat("en-IN", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Asia/Kolkata",
            hour12: false,
        }).format(date);
    };

    const [docs, setDocs] = useState<Document[]>([]);
    const [loadingDocs, setLoadingDocs] = useState(true);

    useEffect(() => {
        setLoadingDocs(true);
        const params = new URLSearchParams({
            client: clientName,
            page: String(page),
            per_page: String(perPage),
        });
        if (subFolder) {
            params.append("subFolder", subFolder);
        }
        api.get<any[]>(`/documents/?${params.toString()}`)
            .then(data => {
                setDocs(data.filter((x: any) => !x.archived));
                setLoadingDocs(false);
            })
            .catch(() => {
                setDocs([]);
                setLoadingDocs(false);
            });
    }, [clientName, subFolder, page]);

    const subFolderDocs = useMemo(() => docs, [docs]);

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

    const filtered = useMemo(() => {
        return subFolderDocs.filter((d) => {
            if (cat !== "All" && d.category !== cat) return false;
            if (selectedModule !== "All" && d.module !== selectedModule) return false;
            if (selectedActivity !== "All" && d.activity !== selectedActivity) return false;
            if (
                selectedSubActivity !== "All" &&
                d.subActivity !== selectedSubActivity
            )
                return false;
            if (!dq.trim()) return true;
            const s = dq.toLowerCase();
            return (
                d.title.toLowerCase().includes(s) ||
                d.description.toLowerCase().includes(s) ||
                d.tags.some((t) => t.toLowerCase().includes(s))
            );
        });
    }, [
        subFolderDocs,
        cat,
        dq,
        selectedModule,
        selectedActivity,
        selectedSubActivity,
    ]);

    const slice = filtered;

    useEffect(() => {
        setPage(1);
    }, [dq, cat, selectedModule, selectedActivity, selectedSubActivity]);

    const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

    if (loadingDocs) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-64" />
                <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                    {Array.from({ length: 8 }).map((_, i) => (
                        <Skeleton key={i} className="h-48 rounded-xl" />
                    ))}
                </div>
            </div>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-5"
        >
            {/* Header */}
            <div className="flex items-center gap-3">
                <motion.div
                    initial={{ rotate: -15, scale: 0.8 }}
                    animate={{ rotate: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 200 }}
                >
                    <FolderOpen
                        className="w-7 h-7 text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]"
                        fill="currentColor"
                        strokeWidth={0}
                    />
                </motion.div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-teal-300 to-cyan-200 bg-clip-text text-transparent">
                    {subFolder ? `${clientName} - ${subFolder}` : clientName}
                </h1>
                <Badge variant="outline" className="border-teal-500/40 text-teal-300 bg-teal-500/10 text-sm font-mono">
                    {filtered.length} doc{filtered.length !== 1 ? "s" : ""}
                </Badge>
                <Link
                    to="/documents/upload"
                    search={{
                        client: clientName,
                        subFolder: subFolder ?? undefined,
                    }}
                    className="ml-auto p-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 text-white hover:from-teal-400 hover:to-cyan-400 transition-all duration-300 flex items-center gap-2 text-sm font-semibold shadow-lg shadow-teal-500/20 hover:shadow-teal-500/40 active:scale-95"
                >
                    <Upload className="w-4 h-4" />
                    Upload
                </Link>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <Input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={`Search ${subFolder ? `${clientName} / ${subFolder}` : clientName} docs…`}
                        className="pl-10 bg-gray-900 border-gray-800 text-gray-100 placeholder:text-gray-500 focus:border-teal-500 focus:ring-teal-500/20"
                    />
                </div>
                <Select value={cat} onValueChange={(v) => setCat(v as Category | "All")}>
                    <SelectTrigger className="w-36 bg-gray-900 border-gray-800 text-gray-200">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-gray-200 text-gray-800">
                        {["All", "Technical", "Finance", "Sales", "HR", "General", "Programs"].map((c) => (
                            <SelectItem key={c} value={c} className="text-gray-800 hover:bg-teal-50 focus:bg-teal-100">
                                {c}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <div className="flex bg-gray-900 rounded-lg p-0.5 border border-gray-800">
                    <button
                        onClick={() => setView("grid")}
                        className={`p-1.5 rounded-md transition-all duration-200 ${view === "grid" ? "bg-teal-500/20 text-teal-300 shadow-inner" : "text-gray-400 hover:text-gray-200"}`}
                    >
                        <Grid3x3 className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => setView("list")}
                        className={`p-1.5 rounded-md transition-all duration-200 ${view === "list" ? "bg-teal-500/20 text-teal-300 shadow-inner" : "text-gray-400 hover:text-gray-200"}`}
                    >
                        <ListIcon className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* SAP Module cascading dropdowns */}
            <div className="flex flex-wrap items-center gap-3">
                <Select value={selectedModule} onValueChange={setSelectedModule}>
                    <SelectTrigger className="w-44 bg-gray-900 border-gray-800 text-gray-200">
                        <SelectValue placeholder="Module" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-gray-200 text-gray-800">
                        <SelectItem value="All" className="text-gray-800 hover:bg-teal-50 focus:bg-teal-100">All Modules</SelectItem>
                        {SAP_MODULES.map((m) => (
                            <SelectItem key={m.name} value={m.name} className="text-gray-800 hover:bg-teal-50 focus:bg-teal-100">
                                {m.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                {selectedModule !== "All" && (
                    <Select value={selectedActivity} onValueChange={setSelectedActivity}>
                        <SelectTrigger className="w-48 bg-gray-900 border-gray-800 text-gray-200">
                            <SelectValue placeholder="Activity" />
                        </SelectTrigger>
                        <SelectContent className="bg-white border-gray-200 text-gray-800">
                            <SelectItem value="All" className="text-gray-800 hover:bg-teal-50 focus:bg-teal-100">All Activities</SelectItem>
                            {availableActivities.map((a) => (
                                <SelectItem key={a.name} value={a.name} className="text-gray-800 hover:bg-teal-50 focus:bg-teal-100">
                                    {a.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                )}

                {selectedActivity !== "All" && availableSubActivities.length > 0 && (
                    <Select value={selectedSubActivity} onValueChange={setSelectedSubActivity}>
                        <SelectTrigger className="w-52 bg-gray-900 border-gray-800 text-gray-200">
                            <SelectValue placeholder="Sub‑Activity" />
                        </SelectTrigger>
                        <SelectContent className="bg-white border-gray-200 text-gray-800">
                            <SelectItem value="All" className="text-gray-800 hover:bg-teal-50 focus:bg-teal-100">All Sub‑Activities</SelectItem>
                            {availableSubActivities.map((s) => (
                                <SelectItem key={s} value={s} className="text-gray-800 hover:bg-teal-50 focus:bg-teal-100">
                                    {s}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                )}

                {selectedModule !== "All" && (
                    <Badge variant="secondary" className="gap-1 bg-gray-800 text-teal-300 border-teal-500/30">
                        {selectedModule}
                        <button onClick={() => setSelectedModule("All")} className="ml-1 hover:text-red-400">×</button>
                    </Badge>
                )}
                {selectedActivity !== "All" && (
                    <Badge variant="secondary" className="gap-1 bg-gray-800 text-teal-300 border-teal-500/30">
                        {selectedActivity}
                        <button onClick={() => setSelectedActivity("All")} className="ml-1 hover:text-red-400">×</button>
                    </Badge>
                )}
                {selectedSubActivity !== "All" && (
                    <Badge variant="secondary" className="gap-1 bg-gray-800 text-teal-300 border-teal-500/30">
                        {selectedSubActivity}
                        <button onClick={() => setSelectedSubActivity("All")} className="ml-1 hover:text-red-400">×</button>
                    </Badge>
                )}
            </div>

            {/* Document list – UPDATED with narrower cards, no description, bold details, prominent chatbot icon */}
            {subFolderDocs.length === 0 ? (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-center py-16 text-gray-500 bg-gray-900/50 rounded-xl border border-gray-800"
                >
                    <FolderOpen className="w-12 h-12 mx-auto mb-3 text-gray-600" />
                    <p className="text-lg font-medium">No documents available in this folder.</p>
                </motion.div>
            ) : filtered.length === 0 ? (
                <Card className="p-12 text-center bg-white border-gray-200">
                    <FileSearch className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-gray-500 text-lg">No documents match your filters.</p>
                </Card>
            ) : view === "grid" ? (
                <motion.div layout className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    <AnimatePresence mode="popLayout">
                        {slice.map((d, i) => {
                            const fileType = d.fileType || d.file_type || "";
                            const updatedAtRaw = d.updatedAt || d.updated_at;
                            const currentVersion = d.currentVersion || d.current_version || "v1.0";
                            const updatedAtDate = updatedAtRaw ? new Date(updatedAtRaw) : null;

                            return (
                                <motion.div
                                    key={d.id}
                                    layout
                                    initial={{ opacity: 0, scale: 0.9, y: 20 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.9 }}
                                    transition={{ duration: 0.2, delay: i * 0.03 }}
                                >
                                    <HoverCard openDelay={300} closeDelay={100}>
                                        <HoverCardTrigger asChild>
                                            <Link to="/documents/$id" params={{ id: d.id }}>
                                                <Card className="p-3 !bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200 hover:border-teal-400 hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 cursor-pointer group h-full" style={{ background: 'none' }}>
                                                    <div className="flex items-center gap-3">
                                                        {/* File icon */}
                                                        <div className="shrink-0">
                                                            <DocIcon type={fileType} className="w-8 h-8 drop-shadow-md" />
                                                        </div>
                                                        {/* File name and details */}
                                                        <div className="flex-1 min-w-0">
                                                            <h3 className="font-bold text-sm truncate text-gray-800 group-hover:text-teal-600 transition-colors">
                                                                {d.title}
                                                            </h3>
                                                            <div className="flex items-center gap-2 mt-1">
                                                                <span className="text-xs font-bold text-gray-600">
                                                                    {updatedAtDate ? formatDistanceToNow(updatedAtDate, { addSuffix: true }) : "—"}
                                                                </span>
                                                                <span className="text-xs font-bold text-gray-600 font-mono">{currentVersion}</span>
                                                            </div>
                                                        </div>
                                                        {/* Chatbot button – bold and colourful */}
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                e.preventDefault();
                                                                navigate({ to: "/chatbot", search: { docId: d.id, docTitle: d.title } });
                                                            }}
                                                            className="shrink-0 p-2 rounded-full bg-teal-100 hover:bg-teal-200 text-teal-600 transition-colors"
                                                            title="Ask Nordia Assistant about this document"
                                                        >
                                                            <Bot className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                </Card>
                                            </Link>
                                        </HoverCardTrigger>
                                        <HoverCardContent side="right" align="start" avoidCollisions={false} className="w-96 p-0 overflow-hidden shadow-2xl border-gray-200 bg-white">
                                            <iframe
                                                src={`${API_BASE}/documents/${d.id}/preview?t=${Date.now()}`}
                                                className="w-full h-52"
                                                title="Document preview"
                                                frameBorder="0"
                                            />
                                        </HoverCardContent>
                                    </HoverCard>
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>
                </motion.div>
            ) : (
                /* LIST VIEW – no description, bold details, prominent chatbot icon */
                <Card className="divide-y divide-gray-200 !bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200 overflow-hidden" style={{ background: 'none' }}>
                    <AnimatePresence mode="popLayout">
                        {slice.map((d, i) => {
                            const fileType = d.fileType || d.file_type || "";
                            const updatedAtRaw = d.updatedAt || d.updated_at;
                            const currentVersion = d.currentVersion || d.current_version || "v1.0";
                            const updatedAtDate = updatedAtRaw ? new Date(updatedAtRaw) : null;

                            return (
                                <motion.div
                                    key={d.id}
                                    layout
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.15, delay: i * 0.02 }}
                                >
                                    <HoverCard openDelay={300} closeDelay={100}>
                                        <HoverCardTrigger asChild>
                                            <Link to="/documents/$id" params={{ id: d.id }} className="flex items-center gap-4 p-3 transition-colors group !bg-gradient-to-br !from-blue-200 !to-emerald-200 hover:!from-blue-300 hover:!to-emerald-300" style={{ background: 'none' }}>
                                                <DocIcon type={fileType} className="w-7 h-7 shrink-0" />
                                                <div className="flex-1 min-w-0">
                                                    <div className="font-bold text-gray-800 truncate group-hover:text-teal-600 transition-colors">{d.title}</div>
                                                </div>
                                                <span className="text-xs font-bold text-gray-600 w-24 text-right">
                                                    {updatedAtDate ? formatDistanceToNow(updatedAtDate, { addSuffix: true }) : "—"}
                                                </span>
                                                <span className="text-xs font-bold text-gray-600 font-mono">{currentVersion}</span>
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        e.preventDefault();
                                                        navigate({ to: "/chatbot", search: { docId: d.id, docTitle: d.title } });
                                                    }}
                                                    className="shrink-0 p-2 rounded-full bg-teal-100 hover:bg-teal-200 text-teal-600 transition-colors"
                                                    title="Ask Nordia Assistant"
                                                >
                                                    <Bot className="w-5 h-5" />
                                                </button>
                                            </Link>
                                        </HoverCardTrigger>
                                        <HoverCardContent side="right" align="start" avoidCollisions={false} sideOffset={-650} className="w-96 p-0 overflow-hidden shadow-2xl border-gray-200 bg-white">
                                            <iframe
                                                src={`${API_BASE}/documents/${d.id}/preview?t=${Date.now()}`}
                                                className="w-full h-52"
                                                title="Document preview"
                                                frameBorder="0"
                                            />
                                        </HoverCardContent>
                                    </HoverCard>
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>
                </Card>
            )}
        </motion.div>
    );
}