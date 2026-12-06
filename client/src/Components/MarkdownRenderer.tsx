'use client';

import React, { useMemo, useState, useRef, useEffect } from 'react';
import { parseMarkdownBlocks, isSafeHref } from '@/lib/markdown-utils';

interface MarkdownRendererProps {
  content: string;
  headingIdMode?: 'slug' | 'index';
  showCopyButton?: boolean;
}

export function renderInlineMarkdown(text: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.85em',
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--brand-terracotta)',
            padding: '0.15rem 0.4rem',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={match.index}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[') && token.includes('](')) {
      const linkMatch = token.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        if (isSafeHref(linkMatch[2])) {
          parts.push(
            <a
              key={match.index}
              href={linkMatch[2].trim()}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--brand-terracotta)', textDecoration: 'underline' }}
            >
              {linkMatch[1]}
            </a>
          );
        } else {
          parts.push(<span key={match.index}>{linkMatch[1]}</span>);
        }
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

export default function MarkdownRenderer({
  content,
  headingIdMode = 'slug',
  showCopyButton = true,
}: MarkdownRendererProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  const handleCopy = async (codeText: string, id: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codeText);
        setCopiedId(id);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
      }
    } catch {
      // Clipboard write unavailable or denied
    }
  };

  let headingCounter = 0;

  return (
    <div className="prose" style={{ fontSize: '1.075rem', lineHeight: 1.8, color: 'var(--text-main)' }}>
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          const codeId = `code-block-${idx}`;
          const isDiff = block.lang === 'diff';
          const lines = block.content.split('\n');

          return (
            <div key={idx} className="code-container" style={{ margin: 'var(--space-5) 0', position: 'relative' }}>
              <div className="code-header">
                <span className="code-filename">{block.lang}</span>
                {showCopyButton && (
                  <button
                    type="button"
                    onClick={() => handleCopy(block.content, codeId)}
                    className="code-copy-action"
                  >
                    {copiedId === codeId ? '✓ Copied' : 'Copy'}
                  </button>
                )}
              </div>
              <pre className="code-pre" style={{ margin: 0 }}>
                <code>
                  {isDiff
                    ? lines.map((line, lIdx) => {
                        let color = 'inherit';
                        let bg = 'transparent';
                        if (line.startsWith('+')) {
                          color = 'var(--status-emerald)';
                          bg = 'rgba(16, 185, 129, 0.08)';
                        } else if (line.startsWith('-')) {
                          color = 'var(--accent-rose)';
                          bg = 'rgba(239, 68, 68, 0.08)';
                        }
                        return (
                          <div
                            key={lIdx}
                            style={{ color, backgroundColor: bg, padding: '0.05rem 0.3rem', borderRadius: '2px' }}
                          >
                            {line}
                          </div>
                        );
                      })
                    : block.content}
                </code>
              </pre>
            </div>
          );
        }

        if (block.type === 'heading') {
          const hid = headingIdMode === 'index' ? `heading-${headingCounter++}` : block.slug;
          if (block.level === 1) {
            return (
              <h1 key={idx} id={hid} style={{ scrollMarginTop: '80px' }}>
                {renderInlineMarkdown(block.text)}
              </h1>
            );
          }
          if (block.level === 2) {
            return (
              <h2 key={idx} id={hid} style={{ scrollMarginTop: '80px' }}>
                {renderInlineMarkdown(block.text)}
              </h2>
            );
          }
          return (
            <h3 key={idx} id={hid} style={{ scrollMarginTop: '80px' }}>
              {renderInlineMarkdown(block.text)}
            </h3>
          );
        }

        if (block.type === 'blockquote') {
          return <blockquote key={idx}>{renderInlineMarkdown(block.text)}</blockquote>;
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag key={idx}>
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInlineMarkdown(item)}</li>
              ))}
            </ListTag>
          );
        }

        if (block.type === 'hr') {
          return (
            <hr
              key={idx}
              style={{ border: 'none', borderTop: '1px solid var(--border-subtle)', margin: '2rem 0' }}
            />
          );
        }

        return <p key={idx}>{renderInlineMarkdown(block.text)}</p>;
      })}
    </div>
  );
}
