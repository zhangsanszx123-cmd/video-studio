export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    text: Boolean(process.env.TOAPIS_API_KEY),
    image: Boolean(process.env.TOAPIS_API_KEY),
    speech: Boolean(process.env.VOLCENGINE_TTS_API_KEY),
    render: false,
  });
}
