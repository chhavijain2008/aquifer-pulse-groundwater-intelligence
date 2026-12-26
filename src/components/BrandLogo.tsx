
interface BrandLogoProps {
  size?: number;
  className?: string;
}

export default function BrandLogo({
  size = 48,
  className = "",
}: BrandLogoProps) {
  return (
    <img
      src="/images/aquifer-logo.png"
      alt="Aquifer Pulse"
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        objectFit: "contain",
        display: "block",
        flexShrink: 0,
      }}
    />
  );
}

