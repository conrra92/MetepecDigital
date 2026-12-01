import { NextRequest } from "next/server";
import { DESTINATION_LOCATIONS_COLLECTION } from "../../../lib/businessApplications";
import { getFirebaseAdminFirestore } from "../../../lib/firebaseAdmin";
import {
  getRequestErrorResponse,
  getVerifiedUser,
  requireAdmin,
} from "../../../lib/requestAuth";
import { isInsideMetepec } from "../../../lib/metepecBoundary";

export const runtime = "nodejs";

type MapLocation = {
  latitude: number;
  longitude: number;
};

function parseMapLocation(value: unknown): MapLocation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const location = value as Record<string, unknown>;
  if (
    typeof location.latitude !== "number" ||
    typeof location.longitude !== "number" ||
    !Number.isFinite(location.latitude) ||
    !Number.isFinite(location.longitude) ||
    !isInsideMetepec(location.latitude, location.longitude)
  ) {
    return null;
  }

  return { latitude: location.latitude, longitude: location.longitude };
}

export async function GET() {
  try {
    const snapshot = await getFirebaseAdminFirestore()
      .collection(DESTINATION_LOCATIONS_COLLECTION)
      .get();
    const locations: Record<string, MapLocation> = {};

    for (const document of snapshot.docs) {
      const location = parseMapLocation(document.get("location"));
      if (location) {
        locations[document.id] = location;
      }
    }

    return Response.json({ locations }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return getRequestErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getVerifiedUser(request);
    requireAdmin(user);

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return Response.json({ error: "El cuerpo de la solicitud debe ser JSON válido." }, { status: 400 });
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return Response.json({ error: "Los datos de ubicación no son válidos." }, { status: 400 });
    }

    const body = payload as Record<string, unknown>;
    const slug = typeof body.slug === "string" ? body.slug : "";
    const location = parseMapLocation(body.location);
    if (!/^[a-z0-9-]{1,100}$/.test(slug) || !location) {
      return Response.json(
        { error: "Selecciona un destino y una ubicación válida dentro de Metepec." },
        { status: 400 },
      );
    }

    await getFirebaseAdminFirestore()
      .collection(DESTINATION_LOCATIONS_COLLECTION)
      .doc(slug)
      .set({ location, updatedAt: new Date().toISOString() }, { merge: true });

    return Response.json({ message: "Ubicación guardada correctamente." });
  } catch (error) {
    return getRequestErrorResponse(error);
  }
}
