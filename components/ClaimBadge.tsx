import type { ClaimStrength } from "@/lib/types";

const STYLE: Record<ClaimStrength, string> = {
  CONFIRMED:
    "border-[#3FA66A] text-[#3FA66A] bg-[#3FA66A]/10",
  REPORTED:
    "border-[#E8A33D] text-[#E8A33D] bg-[#E8A33D]/10",
  INFERENCE:
    "border-[#E8A33D]/60 text-[#E8A33D] bg-transparent border-dashed",
  "NOT ESTABLISHED":
    "border-[#8A8781] text-[#8A8781] bg-transparent",
};

/** Every claim in DRONEX carries its strength next to it. No bare numbers. */
export default function ClaimBadge({ strength }: { strength: ClaimStrength }) {
  return (
    <span
      className={`inline-block border px-1.5 py-px font-mono text-[11px] leading-4 tracking-wider ${STYLE[strength]}`}
      title={`Claim strength: ${strength}`}
    >
      {strength}
    </span>
  );
}
