import ProjectProvider from "@/components/project-provider";
export default async function Layout({children,params}:{children:React.ReactNode;params:Promise<{projectId:string}>}){const {projectId}=await params;return <ProjectProvider key={projectId} id={projectId}>{children}</ProjectProvider>;}
