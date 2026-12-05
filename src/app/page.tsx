import { PortalView } from "@/components/PortalView";

export default async function HomePage(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const kategori = typeof sp.kategori === "string" ? sp.kategori : "Semua";

  return <PortalView initialQuery={q} initialCategory={kategori} />;
}
