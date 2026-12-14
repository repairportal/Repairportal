"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkPassword, endSession, hashPassword, startSession } from "@/lib/auth";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";

export type FormState = { error?: string; ok?: string; id?: string } | undefined;

const SignupSchema = z.object({
  store: z.string().trim().min(2, "Enter your shop's name"),
  name: z.string().trim().min(1, "Enter your name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters for your password"),
  plan: z.string().optional(),
});

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const p = SignupSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const { store, name, email, password } = p.data;
  const plan = PLANS.some((x) => x.id === p.data.plan) ? p.data.plan! : "starter";
  if (await prisma.user.findUnique({ where: { email } })) return { error: "That email already has an account. Log in instead." };
  const passwordHash = await hashPassword(password);
  const { user, s } = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email, name, passwordHash } });
    const s = await tx.store.create({ data: { name: store, email, plan, trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 864e5) } });
    await tx.membership.create({ data: { userId: user.id, storeId: s.id, role: "OWNER" } });
    return { user, s };
  });
  await startSession(user.id, s.id);
  redirect("/app?welcome=1");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const user = await prisma.user.findUnique({ where: { email }, include: { memberships: { orderBy: { createdAt: "asc" } } } });
  if (!user || !(await checkPassword(password, user.passwordHash))) return { error: "Email or password is incorrect." };
  if (!user.memberships.length) return { error: "This login isn't attached to a shop anymore." };
  await startSession(user.id, user.memberships[0].storeId);
  redirect("/app");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
