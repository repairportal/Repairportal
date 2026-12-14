import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import ReviewFeedbackForm from "@/components/ReviewFeedbackForm";

export const metadata = { title: "How did we do?", robots: { index: false } };

export default async function FeedbackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const req = await prisma.reviewRequest.findUnique({ where: { token }, include: { store: { include: { reviewSettings: true } } } });
  if (!req) notFound();
  const s = req.store.reviewSettings;
  const links = [
    s?.googleReviewUrl && { label: "Review us on Google", href: s.googleReviewUrl },
    s?.yelpUrl && { label: "Review us on Yelp", href: s.yelpUrl },
    s?.facebookUrl && { label: "Review us on Facebook", href: s.facebookUrl },
  ].filter(Boolean) as { label: string; href: string }[];
  return (
    <div style={{ maxWidth: 440, margin: "40px auto", padding: "0 16px" }}>
      <div className="card grid">
        <div style={{ textAlign: "center" }}>
          <h1 style={{ marginBottom: 4 }}>{req.store.name}</h1>
          <p className="mut" style={{ margin: 0 }}>How did we do with your repair?</p>
        </div>
        {req.status === "answered" ? <p style={{ textAlign: "center" }}>Thanks, we got your feedback.</p> : <ReviewFeedbackForm token={token} links={links} />}
        {req.store.phone && <p className="small mut" style={{ textAlign: "center", margin: 0 }}>Questions? Call {req.store.phone}</p>}
      </div>
    </div>
  );
}
