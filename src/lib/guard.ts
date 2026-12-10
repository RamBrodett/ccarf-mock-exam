import "server-only";
import { redirect } from "next/navigation";
import { getSessionUser } from "./session";

/** Use at the top of every protected page/layout: returns the user or redirects to /login. */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}
