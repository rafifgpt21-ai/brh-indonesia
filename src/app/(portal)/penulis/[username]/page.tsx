import type { Metadata } from "next";
import { AuthorProfileListingView } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getAuthorByUsernameServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/penulis/[username]">): Promise<Metadata> {
  const { username } = await props.params;
  const [author, settings] = await Promise.all([
    getAuthorByUsernameServer(username),
    getSiteSettingsServer(),
  ]);
  if (!author) return { title: "Penulis Tidak Ditemukan" };
  const title = `${author.name} — ${author.jobTitle}`;
  const description =
    author.bio || `Profil jurnalis dan arsip tulisan ${author.name} di ${settings.brand.siteName}.`;
  const authorHandle = author.username || username;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: `/penulis/${authorHandle}`,
    type: "profile",
    imagePath: `/og/section/penulis/${encodeURIComponent(authorHandle)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([author.name, author.jobTitle, author.avatarUrl]),
  });
}

export default async function AuthorProfilePage(props: PageProps<"/penulis/[username]">) {
  const { username } = await props.params;
  return <AuthorProfileListingView username={username} page={1} />;
}
