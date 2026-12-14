import { LoginForm } from "@/components/AuthForms";
export const metadata = { title: "Log in" };
export default function Page() {
  return <main className="site"><div className="authbox"><LoginForm /></div></main>;
}
