import Link from "next/link";
export default function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="brand"><i>R</i>Repairportal</Link>
  );
}
