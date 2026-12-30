import { authReady } from "../../../lib/auth";
export async function GET() {
  return Response.json({ ai: !!process.env.OPENAI_API_KEY, save: authReady() });
}
