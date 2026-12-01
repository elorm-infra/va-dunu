interface VaDunuMarkProps {
  size?: number;
  inverted?: boolean;
}

export function VaDunuMark({ size = 28, inverted = false }: VaDunuMarkProps) {
  const vesselStroke = inverted ? '#F6F6F2' : 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M20 54H108C108 82 89 102 64 102C39 102 20 82 20 54Z"
        stroke={vesselStroke}
        strokeWidth="9"
        strokeLinejoin="round"
      />
      <path
        d="M36 112H92"
        stroke={vesselStroke}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <circle cx="64" cy="30" r="12" fill="#D43E1C" />
    </svg>
  );
}
