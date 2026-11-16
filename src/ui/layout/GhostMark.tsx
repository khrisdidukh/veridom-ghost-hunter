/**
 * The Veridom Ghost Hunter logo mark (design §13.2): a small ghost.
 * With `title` it is an image with a label; without, it is decorative.
 */
export function GhostMark({
  size = 32,
  title,
}: {
  size?: number;
  title?: string;
}) {
  return (
    <svg
      className="ghost-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <path
        d="M6 28V14a10 10 0 0 1 20 0v14l-3.3-2.6L19.3 28 16 25.4 12.7 28 9.3 25.4z"
        fill="currentColor"
      />
      <circle cx="12.5" cy="14" r="1.6" fill="var(--c-bg)" />
      <circle cx="19.5" cy="14" r="1.6" fill="var(--c-bg)" />
    </svg>
  );
}
