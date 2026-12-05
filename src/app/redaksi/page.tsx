import type { Metadata } from "next";
import { NewsroomStudio } from "@/components/studio/NewsroomStudio";

export const metadata: Metadata = {
  title: "Ruang Redaksi",
  description: "Workspace multi-akun editor BRH Indonesia.",
};

export default async function RedaksiPage(props: PageProps<"/redaksi">) {
  const sp = await props.searchParams;
  const edit = typeof sp.edit === "string" ? sp.edit : undefined;

  return <NewsroomStudio initialEditId={edit} />;
}
