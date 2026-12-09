/* bosai — per-kind detail page (/[kind], DESIGN #27).
   One page per A.A.S kind the dashboard presents; the slug is
   the kind id itself (lib/kind-pages.ts). quake and forecast
   keep their pre-existing dedicated routes (/quakes, /forecast)
   and are not generated here — a static segment wins over this
   dynamic segment in the App Router. */

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import KindDetail from "@/components/KindDetail";
import { KIND_DYNAMIC_SLUGS, kindNeighbours, kindPageBySlug, kindPageHref } from "@/lib/kind-pages";

export function generateStaticParams() {
  return KIND_DYNAMIC_SLUGS.map((kind) => ({ kind }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params;
  const page = kindPageBySlug(kind);
  return { title: page ? page.label : "種別詳細" };
}

export default async function KindPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const page = kindPageBySlug(kind);
  if (!page || page.dedicatedHref) notFound();
  const { prev, next } = kindNeighbours(kind);
  return (
    <div>
      <h1>{page.label}</h1>
      <p className="muted">
        <Link href="/">← トップ（ダッシュボード）へ戻る</Link>
      </p>
      <KindDetail slug={kind} />
      <nav className="kind-nav" aria-label="種別間の移動">
        {prev ? <Link href={kindPageHref(prev)}>← {prev.label}</Link> : <span />}
        <Link href="/">トップへ戻る</Link>
        {next ? <Link href={kindPageHref(next)}>{next.label} →</Link> : <span />}
      </nav>
    </div>
  );
}
