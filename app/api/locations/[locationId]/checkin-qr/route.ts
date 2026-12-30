import QRCode from "qrcode";

import { env } from "@/lib/env";
import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

// Renders the public check-in QR for a location as an SVG. GET is read-only:
// a token is never created here. Activating a location and generating or
// rotating its token is an explicit, audited action in Admin → Locations.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locationId: string }> },
) {
  const auth = await requireApiPermission(PERMISSIONS.LOCATIONS_EDIT);

  if (auth instanceof Response) return auth;
  const { locationId } = await params;

  const location = await prisma.location.findUnique({
    where: { id: locationId },
    select: { id: true, isActive: true, checkinToken: true },
  });
  if (!location) {
    return new Response("Location not found", { status: 404 });
  }
  if (!location.isActive || !location.checkinToken) {
    return new Response("Check-in is not available for this location", {
      status: 404,
    });
  }

  const url = `${env.APP_URL}/checkin/${location.checkinToken}`;
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 1,
  });

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "no-store",
    },
  });
}
