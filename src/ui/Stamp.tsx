/** The green rubber stamp a slip gets once it is fully paid. */
export function Stamp({
  children,
  animate = false,
}: {
  children: string;
  animate?: boolean;
}) {
  return (
    <span
      className={`border-stamp text-stamp pointer-events-none inline-block rotate-[-8deg] rounded-[3px] border-2 px-1.5 py-px text-[13px] leading-tight font-bold tracking-wide opacity-90 mix-blend-multiply condensed ${animate ? 'animate-stamp' : ''}`}
      style={{ boxShadow: 'inset 0 0 0 1px var(--color-stamp)' }}
    >
      {children}
    </span>
  );
}
