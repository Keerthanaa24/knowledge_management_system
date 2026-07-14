import { motion } from "framer-motion";
import { useMemo } from "react";

export function ParticleBackground({ count = 40 }: { count?: number }) {
  const dots = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        id: i,
        size: 4 + Math.random() * 5,
        left: Math.random() * 100,
        top: Math.random() * 100,
        duration: 12 + Math.random() * 18,
        delay: Math.random() * 8,
        xDrift: (Math.random() - 0.5) * 120,
        opacity: 0.25 + Math.random() * 0.4,
      })),
    [count]
  );

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-white to-sky-50" />
      {dots.map((d) => (
        <motion.div
          key={d.id}
          className="absolute rounded-full bg-primary"
          style={{
            width: d.size, height: d.size, left: `${d.left}%`, top: `${d.top}%`,
            opacity: d.opacity, filter: "blur(0.5px)",
          }}
          animate={{ y: [0, -200, -400], x: [0, d.xDrift, 0], opacity: [0, d.opacity, 0] }}
          transition={{ duration: d.duration, delay: d.delay, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}
