import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stars({
  value,
  size = 14,
  className,
  showValue = false,
  count,
}: {
  value: number | null | undefined;
  size?: number;
  className?: string;
  showValue?: boolean;
  count?: number | null;
}) {
  const rating = Number(value ?? 0);
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <span className="inline-flex" aria-label={`Rating ${rating.toFixed(1)} out of 5`}>
        {[1, 2, 3, 4, 5].map((index) => (
          <Star
            key={index}
            width={size}
            height={size}
            className={index <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-slate-300"}
          />
        ))}
      </span>
      {showValue ? (
        <span className="text-xs font-medium text-slate-600">
          {rating.toFixed(1)}
          {typeof count === "number" ? ` (${count})` : ""}
        </span>
      ) : null}
    </span>
  );
}
