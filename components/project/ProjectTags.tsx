import Link from 'next/link';
import { parseTags } from '@/lib/tags';

interface ProjectTagsProps {
  tags: string | null | undefined;
  interactive?: boolean;
}

/**
 * Affiche les hashtags d'un projet en fin de description avec un style grisé discret.
 */
export function ProjectTags({ tags, interactive = true }: ProjectTagsProps) {
  const parsed = parseTags(tags);
  if (parsed.length === 0) return null;

  return (
    <div className="mt-5 flex flex-wrap gap-x-3 gap-y-1.5" aria-label="Hashtags du projet">
      {parsed.map((tag) =>
        interactive ? (
          <Link
            key={tag}
            href={`/projet?q=${encodeURIComponent(tag)}`}
            className="text-xs font-body text-z-muted/55 hover:text-z-muted transition-colors tracking-wide"
          >
            {tag}
          </Link>
        ) : (
          <span
            key={tag}
            className="text-xs font-body text-z-muted/55 tracking-wide"
          >
            {tag}
          </span>
        )
      )}
    </div>
  );
}
