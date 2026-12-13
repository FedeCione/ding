import type { SVGProps } from 'react';

type Props = SVGProps<SVGSVGElement> & { title?: string };

function Svg({ title, children, ...props }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

/** A brass counter bell, the kind you tap at a front desk. */
export function BellIcon(props: Props) {
  return (
    <Svg {...props} viewBox="0 0 32 32" strokeWidth={1.5}>
      <path d="M15 5.5h2" />
      <path d="M16 5.5v3" />
      <path
        d="M5 23c0-6.6 4.9-12 11-12s11 5.4 11 12"
        fill="var(--color-brass-bright)"
        stroke="var(--color-brass)"
      />
      <path
        d="M10.5 16.5c1-1.4 2.4-2.4 4-2.9"
        stroke="#fff"
        strokeOpacity={0.7}
      />
      <rect
        x="3"
        y="23"
        width="26"
        height="3.5"
        rx="1.2"
        fill="var(--color-ink)"
        stroke="var(--color-ink)"
      />
    </Svg>
  );
}

export function PhoneIcon(props: Props) {
  return (
    <Svg {...props}>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 17.5h2" />
    </Svg>
  );
}

export function ChevronIcon({
  direction = 'right',
  ...props
}: Props & { direction?: 'left' | 'right' | 'down' }) {
  const d = {
    right: 'M9 6l6 6-6 6',
    left: 'M15 6l-6 6 6 6',
    down: 'M6 9l6 6 6-6',
  };
  return (
    <Svg {...props}>
      <path d={d[direction]} />
    </Svg>
  );
}

export function DownloadIcon(props: Props) {
  return (
    <Svg {...props}>
      <path d="M12 4v11" />
      <path d="M7.5 10.5L12 15l4.5-4.5" />
      <path d="M5 19h14" />
    </Svg>
  );
}

export function CopyIcon(props: Props) {
  return (
    <Svg {...props}>
      <rect x="8" y="8" width="11" height="12" rx="1.5" />
      <path d="M5 15.5V5.5A1.5 1.5 0 0 1 6.5 4H15" />
    </Svg>
  );
}

export function PlusIcon(props: Props) {
  return (
    <Svg {...props}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

export function SearchIcon(props: Props) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </Svg>
  );
}

export function CloseIcon(props: Props) {
  return (
    <Svg {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  );
}
