import { studioRoute } from "@/lib/session";
import { storyboardResponse } from "@/lib/storyboard-response";

export const runtime = "nodejs";
export const POST = studioRoute(storyboardResponse);
