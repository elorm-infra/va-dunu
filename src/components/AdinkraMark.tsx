interface AdinkraMarkProps {
  size?: number;
  className?: string;
}

export function AdinkraMark({ size = 28, className }: AdinkraMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M56 56H28C22 56 18 52 18 46V32C18 24 24 18 32 18H46C52 18 56 22 56 28V56Z" />
        <circle cx="37" cy="37" r="7" />
        <path d="M72 56H100C106 56 110 52 110 46V32C110 24 104 18 96 18H82C76 18 72 22 72 28V56Z" />
        <circle cx="91" cy="37" r="7" />
        <path d="M56 72H28C22 72 18 76 18 82V96C18 104 24 110 32 110H46C52 110 56 106 56 100V72Z" />
        <circle cx="37" cy="91" r="7" />
        <path d="M72 72H100C106 72 110 76 110 82V96C110 104 104 110 96 110H82C76 110 72 106 72 100V72Z" />
        <circle cx="91" cy="91" r="7" />
      </g>
    </svg>
  );
}
