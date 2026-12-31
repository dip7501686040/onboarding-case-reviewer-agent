import Link from 'next/link';

/** Goes to the page this one belongs to, wherever the user came from. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="button-secondary inline-block">
      ← {label}
    </Link>
  );
}
