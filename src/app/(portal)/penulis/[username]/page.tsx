import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleFeedGrid, PaginationNav } from "@/components/ArticleListCard";
import { getInitials } from "@/lib/format";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getAuthorByUsernameServer, getPaginatedArticlesServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 60;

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
  const sp = await props.searchParams;
  const page = Number(sp.page ?? "1") || 1;

  const [author, pageData] = await Promise.all([
    getAuthorByUsernameServer(username),
    getPaginatedArticlesServer({ authorUsername: username, page, pageSize: 12 }),
  ]);

  if (!author) notFound();

  return (
    <div className="page-wrap portal-page-wrap">
      <header
        className="portal-page-header"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 18,
          alignItems: "center",
        }}
      >
        {author.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={author.avatarUrl}
            alt={author.name}
            style={{ width: 68, height: 68, borderRadius: "50%", objectFit: "cover", border: "1px solid var(--seam-strong)" }}
          />
        ) : (
          <span className="avatar-badge" style={{ width: 68, height: 68, fontSize: 22 }}>
            {getInitials(author.name)}
          </span>
        )}
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: 26 }}>{author.name}</h1>
            {author.ukwLevel && (
              <span className="sponsor-disclosure">
                Sertifikat UKW {author.ukwLevel}
                {author.ukwNumber ? ` · No. ${author.ukwNumber}` : ""}
              </span>
            )}
          </div>
          <div className="meta-line" style={{ marginTop: 4 }}>
            <span>{author.jobTitle}</span>
            <span className="meta-dot">·</span>
            <span>Desk {author.desk}</span>
            <span className="meta-dot">·</span>
            <span className="tabular">{author.articleCount} berita terbit</span>
          </div>
          {author.bio && (
            <p style={{ margin: "10px 0 0", maxWidth: 680, color: "var(--text-secondary)", fontSize: 14, lineHeight: "22px" }}>
              {author.bio}
            </p>
          )}
        </div>
      </header>

      <ArticleFeedGrid articles={pageData.articles} layoutMode="BROADSHEET" />
      <PaginationNav
        page={pageData.page}
        totalPages={pageData.totalPages}
        buildHref={(p) => `/penulis/${author.username}?page=${p}`}
      />
    </div>
  );
}
