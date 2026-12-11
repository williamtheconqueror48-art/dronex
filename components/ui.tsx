export function Panel({
  title,
  right,
  children,
  id,
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="border border-[#262626] bg-[#0A0A0A]">
      <header className="flex items-center justify-between gap-2 border-b border-[#262626] bg-[#111111] px-3 py-2">
        <h2 className="font-mono text-[12px] font-bold tracking-[0.15em] text-[#F4F1EA]">
          {title}
        </h2>
        <div className="flex items-center gap-2">{right}</div>
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[11px] tracking-wider text-[#8A8781]">
        {label}
      </span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full border border-[#262626] bg-black px-2 py-1.5 font-mono text-xs text-[#F4F1EA] outline-none focus:border-[#C1121F] placeholder:text-[#8A8781]/60";

export const btnCls =
  "border border-[#262626] bg-[#111111] px-3 py-1.5 font-mono text-[12px] tracking-wider text-[#F4F1EA] hover:border-[#C1121F] hover:text-white disabled:opacity-40 disabled:hover:border-[#262626]";

export const btnRedCls =
  "border border-[#C1121F] bg-[#C1121F] px-3 py-1.5 font-mono text-[12px] font-bold tracking-wider text-white hover:bg-[#a50e1a] disabled:opacity-40";

export function Mono({ children, dim }: { children: React.ReactNode; dim?: boolean }) {
  return <span className={`font-mono text-xs ${dim ? "text-[#8A8781]" : "text-[#F4F1EA]"}`}>{children}</span>;
}

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="border border-dashed border-[#262626] px-3 py-2 font-mono text-[12px] leading-relaxed text-[#8A8781]">
      {children}
    </p>
  );
}
