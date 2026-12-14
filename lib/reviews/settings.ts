import "server-only";
import { prisma } from "@/lib/db";

export const PLATFORMS: Record<string, string> = { google: "Google", yelp: "Yelp", facebook: "Facebook", private: "Private feedback", manual: "Added by hand" };

export function getReviewSettings(storeId: string) {
  return prisma.reviewSettings.upsert({ where: { storeId }, create: { storeId }, update: {} });
}

export function sentimentFromStars(rating: number, negativeMaxStars: number) {
  if (!rating) return null;
  if (rating <= negativeMaxStars) return "negative";
  return rating >= 4 ? "positive" : "neutral";
}
