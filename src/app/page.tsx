import Projects from "@/components/projects-home";
import LandingPage from "@/components/landing-page";
import { currentAccount } from "@/lib/session";
import CreativeSquarePreview from "@/components/creative-square-preview";
import { listPublicProjects } from "@/lib/public-projects";

export default async function Home() {
  const [user, publicProjects] = await Promise.all([currentAccount(), listPublicProjects()]);
  const showcase = <CreativeSquarePreview projects={publicProjects} />;
  if (!user) {
    const illustrated = publicProjects.filter(project => project.shots.some(shot => shot.imageUrl));
    const featured = illustrated.find(project => project.style === "扁平美漫解说") ?? illustrated[0];
    const preview = featured ? {
      id: featured.id,
      title: featured.title,
      style: featured.style,
      shotCount: featured.shots.length,
      shots: featured.shots.flatMap((shot, index) => shot.imageUrl ? [{ id: shot.id, imageUrl: shot.imageUrl, narration: shot.narration, number: index + 1 }] : []).slice(0, 4),
    } : undefined;
    return <LandingPage showcase={showcase} preview={preview} />;
  }
  const account = user ? { legacyWorkspace: user.legacyWorkspace } : null;
  return <Projects key={user?.id ?? "guest"} account={account} showcase={showcase} />;
}
