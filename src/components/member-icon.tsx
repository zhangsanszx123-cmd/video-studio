export default function MemberIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    profile: "M20 21v-2a7 7 0 0 0-14 0v2 M17 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    security: "M12 3 3 7v6c0 5 9 9 9 9s9-4 9-9V7z M8 12l3 3 5-6",
    projects: "M3 5h7l2 3h9v11H3z",
    film: "M4 3h16v18H4z M4 8h16 M4 16h16 M8 3v18 M16 3v18",
    arrow: "M5 12h14 M13 6l6 6-6 6",
    exit: "M9 5H4v14h5 M14 8l4 4-4 4 M8 12h10",
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name] ?? paths.overview} /></svg>;
}
