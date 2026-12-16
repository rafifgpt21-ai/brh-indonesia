"use client";

import { useSyncExternalStore } from "react";
import { IconPen } from "./Icons";
import { SmartLink as Link } from "./SmartLink";

function subscribeNoop() {
  return () => {};
}

function getEditorCookieSnapshot(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim().startsWith("brhid_editor=1"));
}

export function StaticPageEditLink({ slug }: { slug: string }) {
  const isEditor = useSyncExternalStore(
    subscribeNoop,
    getEditorCookieSnapshot,
    () => false,
  );

  if (!isEditor) return null;

  return (
    <Link
      href={`/redaksi?tab=portal&view=pages&page=${encodeURIComponent(slug)}`}
      prefetchStrategy="none"
      className="btn-ghost btn-compact"
    >
      <IconPen size={13} />
      <span>Sunting di Redaksi</span>
    </Link>
  );
}
