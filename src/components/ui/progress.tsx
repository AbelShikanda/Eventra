import { cn } from "@/lib/utils";
import { clamp } from "@/lib/utils";

const tones = {
  primary: "bg-primary",
  cyan: "bg-cyan",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  muted: "bg-muted",
};

export function Progress({
  value,
  tone = "primary",
  className,
  height = "h-1.5",
}: {
  value: number;
  tone?: keyof typeof tones;
  className?: string;
  height?: string;
}) {
  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-full bg-surface3",
        height,
        className,
      )}
    >
      <div
        className={cn("h-full rounded-full transition-all duration-500", tones[tone])}
        style={{ width: `${clamp(value, 0, 100)}%` }}
      />
    </div>
  );
}

export function ReadinessRing({
  value,
  label,
  tone = "#7c6cff",
  size = 58,
}: {
  value: number;
  label?: string;
  tone?: string;
  size?: number;
}) {
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamp(value, 0, 100) / 100) * circumference;
  return (
    <div className="flex items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#1b2030"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={tone}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[11.5px] font-semibold text-ink">
          {Math.round(value)}%
        </span>
      </div>
      {label && <span className="text-[11.5px] text-muted">{label}</span>}
    </div>
  );
}
