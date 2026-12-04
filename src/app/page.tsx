import Projects from "@/components/projects-home";
import { currentAccount } from "@/lib/session";

export default async function Home() {
  const user = await currentAccount();
  const account = user ? { legacyWorkspace: user.legacyWorkspace } : null;
  return <Projects key={user?.id ?? "guest"} account={account} />;
}
