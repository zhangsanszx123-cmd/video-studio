import Projects from "@/components/projects-home";
import LandingPage from "@/components/landing-page";
import { currentAccount } from "@/lib/session";

export default async function Home() {
  const user = await currentAccount();
  if (!user) return <LandingPage />;
  const account = user ? { legacyWorkspace: user.legacyWorkspace } : null;
  return <Projects key={user?.id ?? "guest"} account={account} />;
}
