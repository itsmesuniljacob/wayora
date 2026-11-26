import { requireUserId } from "@/server/auth";
import { notFound, withApi } from "@/server/http";
import { expireStaleGenerations } from "@/server/repositories/trips";
import { getUsage } from "@/server/repositories/usage";
import { getUser } from "@/server/repositories/users";
import type { MeDto } from "@/shared/trip";

/** Profile plus generation quota. */
export const GET = withApi(async (request) => {
  const userId = await requireUserId(request);
  await expireStaleGenerations(userId); // refunds stuck trips before counting
  const [user, usage] = await Promise.all([getUser(userId), getUsage(userId)]);
  if (!user) throw notFound();

  const me: MeDto = {
    id: user.id,
    email: user.email,
    name: user.name,
    imageUrl: user.imageUrl,
    defaultCurrency: user.defaultCurrency,
    usage,
  };
  return Response.json(me);
});
