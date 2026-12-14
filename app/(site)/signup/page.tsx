import { SignupForm } from "@/components/AuthForms";
export const metadata = { title: "Start free trial" };
export default async function Page({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  return <main className="site"><div className="authbox"><SignupForm plan={plan} /></div></main>;
}
