import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Download, Edit2, Archive, Trash2, FileText, RotateCcw, UploadCloud, X, Bot, ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PageTransition } from "@/components/PageTransition";
import { mockDocs, type Document, type Category } from "@/services/mock-documents";
import { useAuth } from "@/lib/auth-context";
import { DocIcon, categoryColor } from "@/components/DocIcon";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/documents/$id")({ component: DocDetail });

function DocDetail() {
  const formatIST = (isoString: string | null) => {
    if (!isoString) return "N/A";
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
      hour12: false
    }).format(date);
  };
  const { id } = Route.useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [doc, setDoc] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = () => mockDocs.get(id).then((d) => { setDoc(d); setLoading(false); });
  useEffect(() => { reload(); }, [id]);

  const isAdmin = user?.role === "Admin"; 
  const isOwner = doc?.uploadedBy === user?.id || isAdmin;

  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

  const download = () => {
    if (!doc) return;
    const url = `${API_BASE}/documents/${doc.id}/download`;
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.fileName || doc.file_name || "document";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success("Download started");
  };

  const openInNewTab = () => {
    if (!doc) return;
    const url = `${API_BASE}/documents/${doc.id}/preview`;
    window.open(url, "_blank");
  };

  if (loading || !doc) {
    return (
      <PageTransition>
        <div className="max-w-5xl mx-auto space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-96" />
        </div>
      </PageTransition>
    );
  }

  const createdAt = doc.createdAt || doc.created_at || null;
  const updatedAt = doc.updatedAt || doc.updated_at || null;
  const fileType = doc.fileType || doc.file_type || "";
  const fileName = doc.fileName || doc.file_name || "untitled";
  const uploadedBy = doc.uploadedBy || doc.uploaded_by || "Unknown";
  const uploadedByName = doc.uploadedByName || null;
  const currentVersion = doc.currentVersion || doc.current_version || "N/A";
  const tags = Array.isArray(doc.tags) ? doc.tags : [];

  return (
    <PageTransition>
      <div className="max-w-5xl mx-auto py-4 px-4">
        {/* Single‑line header card */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-3 !bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200 flex items-center gap-3" style={{ background: 'none' }}>
            <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
              <DocIcon type={fileType} className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-extrabold text-gray-800 truncate flex-1 min-w-0">
              {doc.title}
            </h1>
            <Badge variant="outline" className={`${categoryColor(doc.category)} font-bold`}>
              {doc.category}
            </Badge>
            <Badge variant="secondary" className="font-mono font-bold">
              {currentVersion}
            </Badge>
            <span className="text-sm font-bold text-gray-700">{doc.size}</span>
            <div className="flex gap-1">
              <Button onClick={download} size="sm" className="active:scale-[0.97] gap-1">
                <Download className="w-4 h-4" /> Download
              </Button>
              <Button onClick={openInNewTab} size="sm" variant="outline" className="active:scale-[0.97] gap-1 border-teal-500 text-teal-700 hover:bg-teal-50">
                <ExternalLink className="w-4 h-4" /> Open
              </Button>
            </div>
          </Card>
        </motion.div>

        <Tabs defaultValue="preview" className="w-full mt-4">
          <TabsList>
            <TabsTrigger value="preview">Document View</TabsTrigger>
            <TabsTrigger value="metadata">Metadata</TabsTrigger>
            <TabsTrigger value="versions">Versions</TabsTrigger>
            {isAdmin && <TabsTrigger value="settings">Settings</TabsTrigger>}
          </TabsList>

          <TabsContent value="preview">
            <Card className="p-2 !bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
              <iframe
                src={`${API_BASE}/documents/${doc.id}/preview?t=${Date.now()}`}
                className="w-full h-[calc(100vh-13rem)] rounded-lg border-0"
                title="Document preview"
                frameBorder="0"
                allowFullScreen
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  const fallback = document.getElementById('preview-fallback');
                  if (fallback) fallback.style.display = 'flex';
                }}
              />
              <div id="preview-fallback" style={{ display: 'none' }} className="bg-blue-50/40 rounded-xl p-16 text-center">
                <DocIcon type={fileType} className="w-16 h-16 mx-auto mb-4" />
                <p className="text-gray-700">Preview could not be loaded.</p>
                <Button variant="outline" onClick={download} className="mt-4">
                  <Download className="w-4 h-4 mr-2" />Download to view
                </Button>
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="metadata">
            <Card className="p-6 space-y-4 !bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
              <Meta label="Title" value={doc.title} />
              <Meta label="Category" value={<Badge variant="outline" className={categoryColor(doc.category)}>{doc.category}</Badge>} />
              <Meta label="Tags" value={<div className="flex flex-wrap gap-1">{tags.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}</div>} />
              <Meta label="Uploaded by" value={uploadedByName || uploadedBy} />
              <Meta label="Uploaded at" value={formatIST(createdAt)} />
              <Meta label="Last modified" value={formatIST(updatedAt)} />
              {isOwner && <EditMetaDialog doc={doc} onSaved={reload} />}
            </Card>
          </TabsContent>

          <TabsContent value="versions">
            <Card className="p-6 !bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="font-semibold text-gray-800">Version History</h3>
                  <p className="text-xs text-gray-600">Current version: <span className="font-mono text-primary">{currentVersion}</span></p>
                </div>
                <NewVersionDialog doc={doc} onSaved={reload} />
              </div>
              <div className="space-y-3">
                {[...(doc.versions || [])].reverse().map((v, i) => {
                  const isCurrent = v.version === currentVersion;
                  return (
                    <motion.div key={v.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                      className={`relative pl-8 pb-4 border-l-2 ${isCurrent ? "border-primary" : "border-border"}`}>
                      <div className={`absolute left-[-7px] top-1 w-3 h-3 rounded-full ${isCurrent ? "bg-primary ring-4 ring-primary/20" : "bg-muted-foreground/40"}`} />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-gray-800">{v.version}</span>
                            {isCurrent && <Badge className="text-[10px]">Current</Badge>}
                          </div>
                          <p className="text-sm text-gray-600 mt-1">{v.notes}</p>
                          <p className="text-xs text-gray-600 mt-1">{v.author} • {v.date ? new Intl.DateTimeFormat('en-IN', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(v.date)) : "N/A"}</p>
                        </div>
                        {!isCurrent && (
                          <div className="flex gap-1">
                            <Button size="sm" variant="outline" onClick={async () => { await mockDocs.revertVersion(doc.id, v.id); toast.success(`Reverted to ${v.version}`); reload(); }}>
                              <RotateCcw className="w-3 h-3 mr-1" />Revert
                            </Button>
                            <Button size="sm" variant="outline" className="text-destructive" onClick={async () => { await mockDocs.deleteVersion(doc.id, v.id); toast.success("Version deleted"); reload(); }}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </Card>
          </TabsContent>

          {isAdmin && (
            <TabsContent value="settings">
              <Card className="p-6 space-y-4 !bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
                {isOwner ? (
                  <>
                    <ArchiveDialog doc={doc} onDone={() => nav({ to: "/archived" })} />
                    {isAdmin && <DeleteDialog doc={doc} onDone={() => nav({ to: "/documents" })} />}
                  </>
                ) : <p className="text-sm text-gray-600">Only owners or admins can change document settings.</p>}
              </Card>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </PageTransition>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-4 items-start">
      <div className="text-sm text-gray-600">{label}</div>
      <div className="col-span-2 text-sm font-medium text-gray-800">{value}</div>
    </div>
  );
}

function EditMetaDialog({ doc, onSaved }: { doc: Document; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<Category>(doc.category);
  const [tagsStr, setTagsStr] = useState((doc.tags || []).join(", "));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Edit2 className="w-4 h-4 mr-2" />Edit Metadata</Button></DialogTrigger>
      <DialogContent className="!bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
        <DialogHeader>
          <DialogTitle className="text-gray-800">Edit Metadata</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-gray-700">Category</Label>
            <Select value={cat} onValueChange={(v) => setCat(v as Category)}>
              <SelectTrigger className="bg-white/80 border-gray-300 text-gray-900"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(["Technical", "Finance", "Sales", "HR", "General"] as Category[]).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-gray-700">Tags (comma-separated)</Label>
            <Input value={tagsStr} onChange={(e) => setTagsStr(e.target.value)} className="bg-white/80 border-gray-300 text-gray-900" />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={async () => {
            await mockDocs.update(doc.id, { category: cat, tags: tagsStr.split(",").map((t) => t.trim()).filter(Boolean) });
            toast.success("Metadata updated"); setOpen(false); onSaved();
          }}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewVersionDialog({ doc, onSaved }: { doc: Document; onSaved: () => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm"><UploadCloud className="w-4 h-4 mr-2" />Upload New Version</Button></DialogTrigger>
      <DialogContent className="!bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
        <DialogHeader>
          <DialogTitle className="text-gray-800">Upload New Version</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2"><Label className="text-gray-700">Version Number</Label><Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="v2.0" className="bg-white/80 border-gray-300 text-gray-900" /></div>
          <div className="space-y-2"><Label className="text-gray-700">Change Notes</Label><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="bg-white/80 border-gray-300 text-gray-900" /></div>
          <div className="space-y-2"><Label className="text-gray-700">File</Label><Input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="bg-white/80 border-gray-300 text-gray-900" /></div>
        </div>
        <DialogFooter>
          <Button disabled={!version || !notes} onClick={async () => {
            try {
              const token = localStorage.getItem("access_token");
              const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";
              const formData = new FormData();
              formData.append("version", version);
              formData.append("notes", notes);
              if (file) formData.append("file", file);
              const response = await fetch(`${API_BASE}/documents/${doc.id}/versions`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
              });
              if (!response.ok) throw new Error("Failed to upload version");
              toast.success(`Version ${version} uploaded`);
              setOpen(false);
              setVersion("");
              setNotes("");
              setFile(null);
              onSaved();
            } catch (err: any) {
              toast.error(err.message || "Upload failed");
            }
          }}>Upload</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ArchiveDialog({ doc, onDone }: { doc: Document; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full justify-start"><Archive className="w-4 h-4 mr-2" />Archive Document</Button>
      </DialogTrigger>
      <DialogContent className="!bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
        <DialogHeader>
          <DialogTitle className="text-gray-800">Archive this document?</DialogTitle>
          <DialogDescription className="text-gray-600">It will be hidden from the main list. You can restore it from the Archived page.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={async () => { await mockDocs.archive(doc.id); toast.success("Document archived"); onDone(); }}>Archive</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ doc, onDone }: { doc: Document; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full justify-start text-destructive hover:text-destructive">
          <Trash2 className="w-4 h-4 mr-2" />Delete Document
        </Button>
      </DialogTrigger>
      <DialogContent className="!bg-gradient-to-br !from-blue-200 !to-emerald-200 border-gray-200" style={{ background: 'none' }}>
        <DialogHeader>
          <DialogTitle className="text-destructive text-gray-800">Delete document permanently?</DialogTitle>
          <DialogDescription className="text-gray-600">This action cannot be undone. Type <span className="font-mono font-bold">DELETE</span> to confirm.</DialogDescription>
        </DialogHeader>
        <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" className="bg-white/80 border-gray-300 text-gray-900" />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" disabled={confirm !== "DELETE"} onClick={async () => {
            await mockDocs.remove(doc.id); toast.success("Document deleted"); onDone();
          }}><X className="w-4 h-4 mr-1" />Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}