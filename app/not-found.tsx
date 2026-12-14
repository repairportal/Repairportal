import Link from "next/link";
export default function NotFound() {
  return <main style={{ padding: 40, textAlign: "center" }}><h1>Not found</h1><p className="mut">That page doesn't exist or belongs to another shop.</p><Link href="/app" className="btn">Back to your shop</Link></main>;
}
