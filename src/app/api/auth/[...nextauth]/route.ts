import type { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { renameLoginError } from "@/lib/login-error";

export const { POST } = handlers;

export async function GET(request: NextRequest) {
  const response = await handlers.GET(request);
  const location = response.headers.get("location");
  if (!location) return response;

  const headers = new Headers(response.headers);
  headers.set("location", renameLoginError(location));
  return new Response(response.body, { status: response.status, headers });
}
