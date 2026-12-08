import { studioRoute } from "@/lib/session";
export const dynamic = "force-dynamic";

export const GET = studioRoute(async function GET() {
  return Response.json({
    text: Boolean(process.env.TOAPIS_API_KEY || process.env.GRSAI_API_KEY),
    image: Boolean(process.env.TOAPIS_API_KEY || process.env.GRSAI_API_KEY),
    speech: Boolean(process.env.VOLCENGINE_TTS_API_KEY),
    render: false,
  });
});
