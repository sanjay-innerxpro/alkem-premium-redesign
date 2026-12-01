import { currentAdmin } from "@/lib/auth";
import { prescriptionFor } from "@/lib/orders";

// A buyer's prescription, for signed-in administrators only. Served as a download with a
// sandboxing CSP so an uploaded file can never run as a page on this site.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await currentAdmin())) return new Response("Not found", { status: 404 });
  const { id } = await params;
  if (!/^NP\d{6}[A-Z0-9]{6}$/.test(id)) return new Response("Not found", { status: 404 });
  const file = await prescriptionFor(id);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `attachment; filename="${id}-${file.name}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
