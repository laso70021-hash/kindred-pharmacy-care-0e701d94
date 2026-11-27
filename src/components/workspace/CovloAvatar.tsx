export function CovloAvatar({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <img
      src="/brand/covlo.png"
      alt="Covlo AI"
      className={`${className} shrink-0 rounded-full object-cover`}
    />
  );
}
