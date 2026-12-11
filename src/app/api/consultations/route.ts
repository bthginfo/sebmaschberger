import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import { cachedAvailability, revalidateConsultations } from "@/lib/server/public-widgets";
import { rateLimit } from "@/lib/db";
import { bookAppointment } from "@/lib/consultations/service";
import { newBooking } from "@/lib/consultations/model";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const GET = handler(async () => json({ slots: await cachedAvailability() }));
export const POST = handler(async (request: Request) => {
  sameOrigin(request);
  await rateLimit(ipKey(request, "appointment"), 8, 60 * 15);
  const booked = await bookAppointment(newBooking.parse(await readJson(request, 5000)));
  revalidateConsultations();
  return json(booked, 201);
});
