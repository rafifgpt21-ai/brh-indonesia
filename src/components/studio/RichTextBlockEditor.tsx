"use client";

import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { StudioArticleBodySkeleton } from "./StudioSkeletons";
import {
  IconAlignCenter,
  IconAlignJustify,
  IconAlignLeft,
  IconBold,
  IconCheck,
  IconClose,
  IconItalic,
  IconLink,
  IconList,
  IconListOrdered,
  IconQuote,
  IconRedo,
  IconStrike,
  IconUnderline,
  IconUndo,
} from "@/components/Icons";

interface RichTextBlockEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  editable?: boolean;
  compact?: boolean;
  framed?: boolean;
}

export function RichTextBlockEditor({
  content,
  onChange,
  placeholder = "Tulis isi berita...",
  editable = true,
  compact = false,
  framed = false,
}: RichTextBlockEditorProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            rel: "noopener noreferrer nofollow",
            target: "_blank",
          },
        },
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    content,
    editable,
    immediatelyRender: false,
    onUpdate: ({ editor: instance }) => {
      onChange(instance.getHTML());
    },
    editorProps: {
      attributes: {
        class: compact
          ? "rdx-tiptap-prose rdx-tiptap-prose-compact"
          : "rdx-tiptap-prose",
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (editor.getHTML() !== content && !editor.isFocused) {
      editor.commands.setContent(content || "", { emitUpdate: false });
    }
  }, [content, editor]);

  useEffect(() => {
    if (editor) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  if (!editor) {
    return (
      <div className={framed ? "rdx-tiptap rdx-tiptap-framed" : "rdx-tiptap"} aria-busy="true" aria-label="Menyiapkan editor">
        <div style={{ padding: "14px 24px" }}>
          <StudioArticleBodySkeleton />
        </div>
      </div>
    );
  }

  const openLinkPopover = () => {
    const existing = editor.getAttributes("link").href as string | undefined;
    setLinkUrl(existing ?? "https://");
    setLinkOpen(true);
  };

  const applyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed || trimmed === "https://") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      const normalized = /^https?:\/\/|^mailto:|^\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
    }
    setLinkOpen(false);
  };

  return (
    <div className={framed ? "rdx-tiptap rdx-tiptap-framed" : "rdx-tiptap"}>
      {editable && (
        <div
          className="rdx-tiptap-toolbar"
          role="toolbar"
          aria-label="Format teks"
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).tagName !== "INPUT") {
              e.preventDefault();
            }
          }}
        >
          <div className="rdx-tb-group">
            <button
              type="button"
              className="rdx-tb-btn"
              data-active={editor.isActive("bold") ? "true" : undefined}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="Tebal (Ctrl+B)"
              aria-label="Tebal"
            >
              <IconBold size={15} />
            </button>
            <button
              type="button"
              className="rdx-tb-btn"
              data-active={editor.isActive("italic") ? "true" : undefined}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="Miring (Ctrl+I)"
              aria-label="Miring"
            >
              <IconItalic size={15} />
            </button>
            <button
              type="button"
              className="rdx-tb-btn"
              data-active={editor.isActive("underline") ? "true" : undefined}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              title="Garis bawah (Ctrl+U)"
              aria-label="Garis bawah"
            >
              <IconUnderline size={15} />
            </button>
            <button
              type="button"
              className="rdx-tb-btn"
              data-active={editor.isActive("strike") ? "true" : undefined}
              onClick={() => editor.chain().focus().toggleStrike().run()}
              title="Coret"
              aria-label="Coret"
            >
              <IconStrike size={15} />
            </button>
          </div>

          {!compact && (
            <>
              <span className="rdx-tb-sep" aria-hidden="true" />
              <div className="rdx-tb-group">
                <button
                  type="button"
                  className="rdx-tb-btn rdx-tb-btn-text"
                  data-active={editor.isActive("heading", { level: 2 }) ? "true" : undefined}
                  onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  title="Subjudul H2"
                >
                  H2
                </button>
                <button
                  type="button"
                  className="rdx-tb-btn rdx-tb-btn-text"
                  data-active={editor.isActive("heading", { level: 3 }) ? "true" : undefined}
                  onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                  title="Subjudul H3"
                >
                  H3
                </button>
              </div>
            </>
          )}

          <span className="rdx-tb-sep" aria-hidden="true" />
          <div className="rdx-tb-group">
            <button
              type="button"
              className="rdx-tb-btn"
              data-active={editor.isActive("bulletList") ? "true" : undefined}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              title="Daftar poin"
              aria-label="Daftar poin"
            >
              <IconList size={15} />
            </button>
            <button
              type="button"
              className="rdx-tb-btn"
              data-active={editor.isActive("orderedList") ? "true" : undefined}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              title="Daftar bernomor"
              aria-label="Daftar bernomor"
            >
              <IconListOrdered size={15} />
            </button>
            {!compact && (
              <button
                type="button"
                className="rdx-tb-btn"
                data-active={editor.isActive("blockquote") ? "true" : undefined}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                title="Kutipan inline"
                aria-label="Kutipan"
              >
                <IconQuote size={15} />
              </button>
            )}
            <button
              type="button"
              className="rdx-tb-btn"
              data-active={editor.isActive("link") || linkOpen ? "true" : undefined}
              onClick={openLinkPopover}
              title="Sisipkan tautan"
              aria-label="Sisipkan tautan"
            >
              <IconLink size={15} />
            </button>
          </div>

          {!compact && (
            <>
              <span className="rdx-tb-sep" aria-hidden="true" />
              <div className="rdx-tb-group">
                <button
                  type="button"
                  className="rdx-tb-btn"
                  data-active={editor.isActive({ textAlign: "left" }) ? "true" : undefined}
                  onClick={() => editor.chain().focus().setTextAlign("left").run()}
                  title="Rata kiri"
                  aria-label="Rata kiri"
                >
                  <IconAlignLeft size={15} />
                </button>
                <button
                  type="button"
                  className="rdx-tb-btn"
                  data-active={editor.isActive({ textAlign: "center" }) ? "true" : undefined}
                  onClick={() => editor.chain().focus().setTextAlign("center").run()}
                  title="Rata tengah"
                  aria-label="Rata tengah"
                >
                  <IconAlignCenter size={15} />
                </button>
                <button
                  type="button"
                  className="rdx-tb-btn"
                  data-active={editor.isActive({ textAlign: "justify" }) ? "true" : undefined}
                  onClick={() => editor.chain().focus().setTextAlign("justify").run()}
                  title="Rata kanan-kiri"
                  aria-label="Rata kanan-kiri"
                >
                  <IconAlignJustify size={15} />
                </button>
              </div>
            </>
          )}

          <span className="rdx-tb-sep" aria-hidden="true" />
          <div className="rdx-tb-group">
            <button
              type="button"
              className="rdx-tb-btn"
              disabled={!editor.can().undo()}
              onClick={() => editor.chain().focus().undo().run()}
              title="Urungkan (Ctrl+Z)"
              aria-label="Urungkan"
            >
              <IconUndo size={15} />
            </button>
            <button
              type="button"
              className="rdx-tb-btn"
              disabled={!editor.can().redo()}
              onClick={() => editor.chain().focus().redo().run()}
              title="Ulangi (Ctrl+Y)"
              aria-label="Ulangi"
            >
              <IconRedo size={15} />
            </button>
          </div>
        </div>
      )}

      {linkOpen && editable && (
        <form onSubmit={applyLink} className="rdx-tiptap-link-bar">
          <input
            type="url"
            className="rdx-input rdx-tiptap-link-input"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://contoh.id/sumber"
            aria-label="URL tautan"
            autoFocus
          />
          <div className="rdx-tiptap-link-actions">
            <button type="submit" className="rdx-btn rdx-btn-primary rdx-btn-sm">
              <IconCheck size={14} />
              <span>Pasang</span>
            </button>
            {editor.isActive("link") && (
              <button
                type="button"
                className="rdx-btn rdx-btn-danger rdx-btn-sm"
                onClick={() => {
                  editor.chain().focus().extendMarkRange("link").unsetLink().run();
                  setLinkOpen(false);
                }}
              >
                Lepas
              </button>
            )}
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
              onClick={() => setLinkOpen(false)}
              aria-label="Tutup input tautan"
            >
              <IconClose size={14} />
            </button>
          </div>
        </form>
      )}

      <div
        className="rdx-tiptap-editor-wrap"
        onClick={() => {
          if (editable && !editor.isFocused) {
            editor.commands.focus();
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
