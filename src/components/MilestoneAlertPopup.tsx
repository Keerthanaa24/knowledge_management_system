import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Trophy, PartyPopper, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/services/api";

interface Milestone {
    id: number;
    user_id: string;
    user_name: string;
    points_threshold: number;
}

interface Props {
    milestones: Milestone[];
    onClose: () => void;
}

export function MilestoneAlertPopup({ milestones, onClose }: Props) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [remindLater, setRemindLater] = useState(false);

    const current = milestones[currentIndex] || milestones[0];
    if (!current) return null;

    const handleDone = async () => {
        try {
            await api.post(`/dashboard/milestones/${current.id}/acknowledge`, {});
            goNext();
        } catch (e) {
            // If error, still go next (optimistic UI)
            goNext();
        }
    };

    const handleRemindLater = () => {
        setRemindLater(true);
        setTimeout(() => onClose(), 500);
    };

    const goNext = () => {
        if (currentIndex + 1 < milestones.length) {
            setCurrentIndex((prev) => prev + 1);
        } else {
            onClose();
        }
    };

    return (
        <AnimatePresence>
            <motion.div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
            >
                <motion.div
                    className="relative bg-gradient-to-br from-[#0f1b3a] via-[#102a4c] to-[#0d192b] border border-teal-500/30 rounded-3xl p-8 max-w-lg w-[90%] text-center shadow-2xl shadow-teal-500/20"
                    initial={{ scale: 0.5, y: 40, rotate: -3 }}
                    animate={{ scale: 1, y: 0, rotate: 0 }}
                    exit={{ scale: 0.8, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 120, damping: 12 }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Close button (X) */}
                    <button
                        onClick={onClose}
                        className="absolute top-4 right-4 text-gray-400 hover:text-white transition"
                    >
                        <X className="w-5 h-5" />
                    </button>

                    {/* Floating emoji particles */}
                    <div className="absolute -top-4 -left-4">
                        <motion.div
                            animate={{ y: [0, -10, 0], rotate: [0, 10, -10, 0] }}
                            transition={{ duration: 2, repeat: Infinity }}
                        >
                            <Trophy className="w-10 h-10 text-yellow-400 drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]" />
                        </motion.div>
                    </div>
                    <div className="absolute -top-2 -right-2">
                        <motion.div
                            animate={{ scale: [1, 1.3, 1] }}
                            transition={{ duration: 1.5, repeat: Infinity }}
                        >

                        </motion.div>
                    </div>

                    {/* Content */}
                    <motion.div
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.2 }}
                    >
                        <PartyPopper className="w-12 h-12 mx-auto text-pink-400 mb-3 animate-bounce" />
                        <h2 className="text-2xl font-extrabold text-white mb-2">
                            🎉 Milestone Achieved! 🎉
                        </h2>
                        <p className="text-teal-200/80 text-lg">
                            <span className="font-bold text-yellow-300">{current.user_name}</span> has just reached{" "}
                            <span className="font-bold text-white">{current.points_threshold.toLocaleString()} reward points!</span>
                        </p>
                        <div className="mt-4 flex justify-center gap-3">
                            <Button
                                onClick={handleDone}
                                className="bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-400 hover:to-cyan-400 text-white font-bold px-6 py-2.5 rounded-lg shadow-lg shadow-teal-500/30 transition-all duration-300 hover:shadow-teal-500/50 active:scale-95"
                            >
                                Done ✅
                            </Button>
                            <Button
                                onClick={handleRemindLater}
                                variant="ghost"
                                className="border border-teal-400/40 text-teal-200 hover:bg-teal-500/20 hover:text-white font-bold px-6 py-2.5 rounded-lg transition-all duration-300 active:scale-95"
                            >
                                Remind me later ⏰
                            </Button>
                        </div>
                        {milestones.length > 1 && (
                            <p className="text-xs text-gray-500 mt-3">
                                {currentIndex + 1} of {milestones.length} new milestones
                            </p>
                        )}
                    </motion.div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}