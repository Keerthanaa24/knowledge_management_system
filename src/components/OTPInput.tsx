import { useRef, useState, type KeyboardEvent, type ClipboardEvent } from "react";

interface Props {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  error?: boolean;
}

export function OTPInput({ value, onChange, length = 6, error }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [shake, setShake] = useState(false);

  const digits = value.padEnd(length, " ").split("").slice(0, length);

  const set = (i: number, v: string) => {
    const clean = v.replace(/\D/g, "").slice(-1);
    const arr = value.split("");
    arr[i] = clean;
    const next = arr.join("").slice(0, length);
    onChange(next);
    if (clean && i < length - 1) refs.current[i + 1]?.focus();
  };

  const handleKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i].trim() && i > 0) refs.current[i - 1]?.focus();
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    onChange(text);
    refs.current[Math.min(text.length, length - 1)]?.focus();
  };

  if (error && !shake) { setShake(true); setTimeout(() => setShake(false), 500); }

  return (
    <div className={`flex gap-2 justify-center ${shake ? "animate-shake" : ""}`}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          inputMode="numeric"
          maxLength={1}
          value={d.trim()}
          onChange={(e) => set(i, e.target.value)}
          onKeyDown={(e) => handleKey(i, e)}
          onPaste={handlePaste}
          className={`w-12 h-14 text-center text-2xl font-semibold rounded-lg border-2 bg-white outline-none transition-all
            ${error ? "border-destructive" : "border-input focus:border-primary focus:ring-4 focus:ring-primary/20"}`}
        />
      ))}
    </div>
  );
}
