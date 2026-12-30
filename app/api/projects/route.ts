import { getServerSession } from "next-auth";
import { authOptions, authReady } from "../../../lib/auth";
import { projectSchema } from "../../../lib/model";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
export async function GET() {
  if (!authReady())
    return Response.json(
      {
        error:
          "Save setup needed: configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, NEXTAUTH_SECRET, and NEXTAUTH_URL. See README.",
      },
      { status: 503 },
    );
  const session = await getServerSession(authOptions);
  if (!session?.user?.email)
    return Response.json(
      { error: "Google sign-in is required." },
      { status: 401 },
    );
  const file = path.join(
    process.env.PRESIM_DATA_DIR || path.join(process.cwd(), ".presim-data"),
    createHash("sha256").update(session.user.email).digest("hex") + ".json",
  );
  try {
    return Response.json({
      project: projectSchema.parse(JSON.parse(await readFile(file, "utf8"))),
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT")
      return Response.json({ project: null });
    return Response.json(
      { error: "Could not read saved project." },
      { status: 500 },
    );
  }
}
export async function POST(req: Request) {
  if (!authReady())
    return Response.json(
      {
        error:
          "Save setup needed. Configure Google OAuth and NEXTAUTH_SECRET. See README.",
      },
      { status: 503 },
    );
  if (req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL!).origin)
    return Response.json({ error: "Origin rejected." }, { status: 403 });
  const session = await getServerSession(authOptions);
  if (!session?.user?.email)
    return Response.json(
      { error: "Google sign-in is required." },
      { status: 401 },
    );
  try {
    const data = projectSchema.parse(await req.json());
    const dir =
      process.env.PRESIM_DATA_DIR || path.join(process.cwd(), ".presim-data");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const file = path.join(
      dir,
      createHash("sha256").update(session.user.email).digest("hex") + ".json",
    );
    const temp = file + "." + randomUUID();
    await writeFile(temp, JSON.stringify(data), { mode: 0o600 });
    await rename(temp, file);
    return Response.json({ saved: true });
  } catch {
    return Response.json(
      { error: "Project validation or storage failed." },
      { status: 400 },
    );
  }
}
