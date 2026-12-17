import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { AuthorProfileListingView, parseStaticPageParam } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getAuthorByUsernameServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(
  props: PageProps<"/penulis/[username]/hal/[page]">,
): Promise<Metadata> {
  const { username, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  const [author, settings] = await Promise.all([
    getAuthorByUsernameServer(username),
    getSiteSettingsServer(),
  ]);
  if (!author || !page) return { title: "Penulis Tidak Ditemukan" };
  const title = `${author.name} — ${author.jobTitle} (Halaman ${page})`;
  const description =
    author.bio || `Profil jurnalis dan arsip tulisan ${author.name} di ${settings.brand.siteName}.`;
  const authorHandle = author.username || username;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: page > 1 ? `/penulis/${authorHandle}/hal/${page}` : `/penulis/${authorHandle}`,
    type: "profile",
    imagePath: `/og/section/penulis/${encodeURIComponent(authorHandle)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([author.name, author.jobTitle, author.avatarUrl]),
  });
}

export default async function AuthorProfilePaginatedPage(
  props: PageProps<"/penulis/[username]/hal/[page]">,
) {
  const { username, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  if (!page) notFound();
  if (page === 1) permanentRedirect(`/penulis/${username}`);
  return <AuthorProfileListingView username={username} page={page} />;
}
