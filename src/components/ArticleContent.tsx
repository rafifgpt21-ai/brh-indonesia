import { slugify } from "@/lib/format";

export interface ContentHeading {
  id: string;
  text: string;
}

export function extractHeadings(content: string): ContentHeading[] {
  const headings: ContentHeading[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      if (text) {
        headings.push({
          id: slugify(text) || `bagian-${headings.length + 1}`,
          text,
        });
      }
    }
  }
  return headings;
}

interface ArticleContentProps {
  content: string;
  scale?: "sm" | "md" | "lg";
}

export function ArticleContent({ content, scale = "md" }: ArticleContentProps) {
  const blocks = content
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  return (
    <div className="article-prose" data-scale={scale}>
      {blocks.map((block, index) => {
        if (block.startsWith("## ")) {
          const text = block.slice(3).trim();
          const id = slugify(text) || `bagian-${index}`;
          return (
            <h2 key={index} id={id}>
              {text}
            </h2>
          );
        }

        if (block.startsWith("### ")) {
          return <h3 key={index}>{block.slice(4).trim()}</h3>;
        }

        if (block.startsWith("> ")) {
          const quote = block
            .split(/\r?\n/)
            .map((line) => line.replace(/^>\s?/, ""))
            .join(" ");
          return <blockquote key={index}>{quote}</blockquote>;
        }

        const lines = block.split(/\r?\n/).map((line) => line.trim());
        if (lines.every((line) => line.startsWith("- ") || line.startsWith("* "))) {
          return (
            <ul key={index}>
              {lines.map((line, liIdx) => (
                <li key={liIdx}>{line.slice(2).trim()}</li>
              ))}
            </ul>
          );
        }

        return <p key={index}>{block}</p>;
      })}
    </div>
  );
}
