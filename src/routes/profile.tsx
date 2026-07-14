import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import {
    Mail,
    Phone,
    Clock,
    FileText,
    Upload,
    Eye,
    LogOut,
    Camera,
    Activity,
    Shield,
    User,
    KeyRound,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { PageTransition } from "@/components/PageTransition";
import { useAuth } from "@/lib/auth-context";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { api, getValidToken } from "@/services/api";

// ── Types ────────────────────────────────
interface ProfileData {
    user: {
        employee_id: string;
        name: string;
        email: string;
        phone: string;
        role: string;
        profile_photo?: string;
        last_login?: string | null;
    };
    stats: {
        uploads: number;
        versions: number;
    };
    recent_activity: {
        id: string;
        document_id: number;
        title: string;
        action: string;
        created_at: string;
    }[];
}

// ── Route ──
export const Route = createFileRoute("/profile")({
    ssr: false,
    loader: async (): Promise<ProfileData> => {
        return api.get<ProfileData>("/profile");
    },
    component: ProfilePage,
});

// ── Animations ───────────────────────────
const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { staggerChildren: 0.05, delayChildren: 0.05 },
    },
};

const itemVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { type: "spring", stiffness: 120, damping: 16 },
    },
};

// Shared Premium Uniform Card Style
const UNIFORM_CARD_CLASS = "p-8 bg-gradient-to-br from-slate-200/95 via-sky-100/90 to-teal-100/95 border border-white/50 shadow-xl shadow-slate-900/10 rounded-2xl backdrop-blur-xl ring-1 ring-black/5";

function ProfilePage() {
    const { user, logout, setUser } = useAuth();
    const initialData = Route.useLoaderData() as ProfileData;
    const [profileData, setProfileData] = useState<ProfileData>(initialData);
    const [photoUploading, setPhotoUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        api.get<ProfileData>("/profile")
            .then(data => {
                setProfileData(data);
                if (data.user.profile_photo && user) {
                    const updatedUser = { ...user, profile_photo: data.user.profile_photo };
                    setUser(updatedUser);
                    localStorage.setItem("user", JSON.stringify(updatedUser));
                }
            })
            .catch(console.error);
    }, []);

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            toast.error("Image must be under 2 MB");
            return;
        }

        setPhotoUploading(true);
        try {
            const token = await getValidToken();
            if (!token) throw new Error("Not authenticated");

            const formData = new FormData();
            formData.append("file", file);
            const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";
            const res = await fetch(`${API_BASE}/profile/photo`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            if (res.ok) {
                toast.success("Profile photo updated");
                const updated = await api.get<ProfileData>("/profile");
                setProfileData(updated);
                if (updated.user.profile_photo && user) {
                    const newUser = { ...user, profile_photo: updated.user.profile_photo };
                    setUser(newUser);
                    localStorage.setItem("user", JSON.stringify(newUser));
                }
            } else {
                toast.error("Upload failed");
            }
        } catch {
            toast.error("Upload failed");
        } finally {
            setPhotoUploading(false);
        }
    };

    if (!user) return null;

    const recentActions = (profileData?.recent_activity || [])
        .filter(log => log.action === "uploaded" || log.action === "updated")
        .slice(0, 10);

    const actionBadge = (action: string) => (
        <Badge className="bg-slate-900/90 hover:bg-slate-900 text-cyan-300 border-0 text-xs px-2.5 py-0.5 font-semibold rounded-md shadow-sm">
            {action}
        </Badge>
    );

    return (
        <PageTransition>
            <div className="min-h-screen bg-slate-950 relative overflow-hidden">
                {/* Refined clean atmospheric glows */}
                <div className="absolute -top-40 left-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-[130px] pointer-events-none" />
                <div className="absolute top-1/3 right-12 w-[500px] h-[500px] bg-teal-500/5 rounded-full blur-[150px] pointer-events-none" />

                <div className="max-w-3xl mx-auto space-y-6 p-4 py-12 relative z-10">

                    {/* 1. Profile Identity Card */}
                    <motion.div variants={containerVariants} initial="hidden" animate="visible">
                        <motion.div variants={itemVariants}>
                            <Card className={UNIFORM_CARD_CLASS}>
                                <div className="flex flex-col sm:flex-row items-center gap-6">
                                    {/* Avatar Photo */}
                                    <motion.div
                                        className="relative group/photo shrink-0"
                                        whileHover={{ scale: 1.03 }}
                                        transition={{ type: "spring", stiffness: 300 }}
                                    >
                                        <div
                                            className="w-26 h-26 rounded-full overflow-hidden border-4 border-white/90 shadow-lg shadow-slate-900/10 cursor-pointer group-hover/photo:border-white transition-all duration-300"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            {profileData.user.profile_photo ? (
                                                <img
                                                    src={profileData.user.profile_photo}
                                                    alt="Profile"
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-slate-900 flex items-center justify-center">
                                                    <span className="text-3xl font-bold text-teal-300">
                                                        {profileData.user.name?.charAt(0)?.toUpperCase() || user.id.slice(0, 1)}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                        <div
                                            className="absolute inset-0 rounded-full bg-slate-950/20 flex items-center justify-center opacity-0 group-hover/photo:opacity-100 transition-opacity cursor-pointer"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            <Camera className="w-6 h-6 text-white" />
                                        </div>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={handlePhotoUpload}
                                            disabled={photoUploading}
                                        />
                                    </motion.div>

                                    {/* Identity Details */}
                                    <div className="flex-1 text-center sm:text-left">
                                        <h1 className="text-3xl font-black text-slate-900 tracking-tight">
                                            {profileData.user.name}
                                        </h1>
                                        <p className="text-slate-600 font-semibold mt-0.5 text-base">
                                            {profileData.user.email}
                                        </p>
                                        <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-2.5">
                                            <Badge className="bg-slate-900 text-teal-300 font-bold px-3 py-0.5 rounded-md border-0 shadow-sm">
                                                {profileData.user.employee_id}
                                            </Badge>
                                        </div>
                                    </div>

                                    {/* Uniform Executive Action Controls */}
                                    <div className="flex flex-col gap-2.5 self-stretch sm:self-center min-w-[175px]">
                                        <ChangePasswordButton />
                                        <Button
                                            variant="ghost"
                                            className="w-full bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-900/10 rounded-xl transition-all duration-200 font-bold h-10 px-4 border-0"
                                            onClick={logout}
                                        >
                                            <LogOut className="w-4 h-4 mr-2 shrink-0" />
                                            Logout
                                        </Button>
                                    </div>
                                </div>
                            </Card>
                        </motion.div>
                    </motion.div>

                    {/* 2. Account Details Card */}
                    <motion.div variants={containerVariants} initial="hidden" animate="visible">
                        <motion.div variants={itemVariants}>
                            <Card className={UNIFORM_CARD_CLASS}>
                                <div className="flex items-center gap-2.5 mb-6">
                                    <div className="p-2 rounded-xl bg-slate-900/5 border border-slate-900/10">
                                        <Shield className="w-5 h-5 text-slate-800" />
                                    </div>
                                    <h2 className="text-2xl font-black text-slate-900 tracking-tight">Account Details</h2>
                                </div>

                                <div className="grid sm:grid-cols-2 gap-4">
                                    {[
                                        { icon: User, label: "Employee ID", value: profileData.user.employee_id },
                                        { icon: Mail, label: "Email Address", value: profileData.user.email },
                                        { icon: Phone, label: "Phone Number", value: profileData.user.phone || "—" },
                                        {
                                            icon: Clock,
                                            label: "Last Login Session",
                                            value: profileData.user.last_login
                                                ? formatDistanceToNow(new Date(profileData.user.last_login), { addSuffix: true })
                                                : "Never",
                                        },
                                    ].map((item) => (
                                        <div
                                            key={item.label}
                                            className="flex items-center gap-3 bg-white/40 p-3.5 rounded-xl border border-white/60 shadow-sm"
                                        >
                                            <div className="p-2 rounded-lg bg-slate-900/5">
                                                <item.icon className="w-4 h-4 text-slate-800" />
                                            </div>
                                            <div>
                                                <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">{item.label}</div>
                                                <div className="font-bold text-slate-900 text-sm mt-0.5">{item.value}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        </motion.div>
                    </motion.div>

                    {/* 3. Recent Activity Card */}
                    <motion.div variants={containerVariants} initial="hidden" animate="visible">
                        <motion.div variants={itemVariants}>
                            <Card className={UNIFORM_CARD_CLASS}>
                                <div className="flex items-center gap-2.5 mb-6">
                                    <div className="p-2 rounded-xl bg-slate-900/5 border border-slate-900/10">
                                        <Activity className="w-5 h-5 text-slate-800" />
                                    </div>
                                    <h2 className="text-2xl font-black text-slate-900 tracking-tight">Recent Activity</h2>
                                    <Badge className="ml-auto bg-slate-900 text-teal-300 border-0 font-bold px-2.5 py-0.5 rounded-md">
                                        {recentActions.length} Logs
                                    </Badge>
                                </div>

                                {recentActions.length === 0 ? (
                                    <p className="text-sm text-slate-500 text-center font-semibold py-6">
                                        No activity recorded yet.
                                    </p>
                                ) : (
                                    <div className="space-y-1.5">
                                        <AnimatePresence>
                                            {recentActions.map((log, i) => (
                                                <motion.div
                                                    key={log.id}
                                                    initial={{ opacity: 0, y: 5 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{ delay: i * 0.03 }}
                                                    className="flex items-center justify-between gap-3 py-2.5 px-4 rounded-xl bg-white/30 border border-white/40 shadow-sm"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="p-2 rounded-lg bg-slate-900/5">
                                                            <FileText className="w-4 h-4 text-slate-800" />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-bold text-slate-900 truncate">{log.title}</p>
                                                            <p className="text-xs text-slate-500 font-medium">
                                                                {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="shrink-0">{actionBadge(log.action)}</div>
                                                </motion.div>
                                            ))}
                                        </AnimatePresence>
                                    </div>
                                )}

                                <Separator className="my-5 bg-slate-900/10" />

                                <div className="flex gap-3 text-sm">
                                    <div className="flex items-center gap-2 bg-white/50 px-3.5 py-1.5 rounded-xl border border-white/60 text-slate-700 font-semibold shadow-sm">
                                        <Upload className="w-4 h-4 text-slate-800" />
                                        <span className="font-black text-slate-900">{profileData.stats.uploads}</span> Uploads
                                    </div>
                                    <div className="flex items-center gap-2 bg-white/50 px-3.5 py-1.5 rounded-xl border border-white/60 text-slate-700 font-semibold shadow-sm">
                                        <Eye className="w-4 h-4 text-slate-800" />
                                        <span className="font-black text-slate-900">{profileData.stats.versions}</span> Versions
                                    </div>
                                </div>
                            </Card>
                        </motion.div>
                    </motion.div>
                </div>
            </div>
        </PageTransition>
    );
}

// ── Change Password Dialog ──
function ChangePasswordButton() {
    const [open, setOpen] = useState(false);
    const [current, setCurrent] = useState("");
    const [newPw, setNewPw] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loading, setLoading] = useState(false);

    const handleChange = async () => {
        if (!current || !newPw || newPw !== confirm) {
            toast.error("Please fill all fields correctly.");
            return;
        }

        setLoading(true);
        try {
            await api.post("/auth/change-password", {
                current_password: current,
                new_password: newPw,
                value: confirm,
            });
            toast.success("Password changed successfully");
            setOpen(false);
            setCurrent("");
            setNewPw("");
            setConfirm("");
        } catch (err: any) {
            toast.error(err?.detail || "Password change failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button
                variant="ghost"
                onClick={() => setOpen(true)}
                className="w-full bg-slate-900 hover:bg-slate-850 text-teal-300 font-bold shadow-md shadow-slate-950/20 transition-all duration-200 rounded-xl border-0 h-10 px-4"
            >
                <KeyRound className="w-4 h-4 mr-2 shrink-0" />
                Change Password
            </Button>
            <DialogContent className="bg-gray-800 border border-gray-700 text-white">
                <DialogHeader>
                    <DialogTitle className="text-white">Change Password</DialogTitle>
                    <DialogDescription className="text-gray-400">
                        Enter your current password and a new one.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    <div className="space-y-1">
                        <Label className="text-gray-300">Current Password</Label>
                        <Input
                            type="password"
                            value={current}
                            onChange={(e) => setCurrent(e.target.value)}
                            className="bg-gray-700 border-gray-600 text-white"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label className="text-gray-300">New Password</Label>
                        <Input
                            type="password"
                            value={newPw}
                            onChange={(e) => setNewPw(e.target.value)}
                            className="bg-gray-700 border-gray-600 text-white"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label className="text-gray-300">Confirm New Password</Label>
                        <Input
                            type="password"
                            value={confirm}
                            onChange={(e) => setConfirm(e.target.value)}
                            className="bg-gray-700 border-gray-600 text-white"
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)} className="border-gray-600 text-gray-300 hover:bg-gray-700">
                        Cancel
                    </Button>
                    <Button onClick={handleChange} disabled={loading} className="bg-teal-600 hover:bg-teal-500 text-white">
                        {loading ? "Saving…" : "Save"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}