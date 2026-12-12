/** Decorative: always render it next to the product name. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M72 24H184A44 44 0 0 1 228 68V152A44 44 0 0 1 184 196H116L68 234V196A44 44 0 0 1 28 152V68A44 44 0 0 1 72 24ZM100 54V74H112V102L80 157.43A8 8 0 0 0 87 169H169A8 8 0 0 0 176 157.43L144 102V74H156V54Z"
      />
    </svg>
  )
}
