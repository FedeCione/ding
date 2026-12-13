/** The green rubber stamp a slip gets once it is fully paid. */
export function Stamp({
  children,
  animate = false,
  small = false,
}: {
  children: string;
  animate?: boolean;
  /** For short slips, where it takes the place of the number. */
  small?: boolean;
}) {
  const size = small
    ? 'rotate-[-6deg] border-[1.5px] px-1 py-0 text-[11px]'
    : 'rotate-[-8deg] border-2 px-1.5 py-px text-[13px]';
  return (
    <span
      className={`border-stamp text-stamp pointer-events-none inline-block rounded-[3px] leading-tight font-bold tracking-wide opacity-90 mix-blend-multiply condensed ${size} ${animate ? 'animate-stamp' : ''}`}
      style={{ boxShadow: 'inset 0 0 0 1px var(--color-stamp)' }}
    >
      {children}
    </span>
  );
}
