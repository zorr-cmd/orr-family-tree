import React from 'react';

export function stripInlineMarkdown(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/—/g, ' - ')
    .replace(/–/g, '-')
    .replace(/\*\*\*([\s\S]+?)\*\*\*/g, '$1')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

export function renderInlineMarkdown(raw: string, depth = 0): React.ReactNode {
  if (!raw) return null;
  const cleaned = raw.replace(/—/g, ' - ').replace(/–/g, '-');
  if (depth >= 3) return cleaned;
  const regex =
    /(\*\*\*([\s\S]+?)\*\*\*|\*\*([\s\S]+?)\*\*|\*([^*]+)\*|`([^`]+)`)/g;
  const out: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = regex.exec(cleaned)) !== null) {
    if (match.index > last) {
      out.push(cleaned.slice(last, match.index));
    }
    if (match[2] !== undefined) {
      out.push(
        <strong key={`bi-${k++}`} style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>
          <em>{renderInlineMarkdown(match[2], depth + 1)}</em>
        </strong>
      );
    } else if (match[3] !== undefined) {
      out.push(
        <strong key={`b-${k++}`} style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>
          {renderInlineMarkdown(match[3], depth + 1)}
        </strong>
      );
    } else if (match[4] !== undefined) {
      out.push(<em key={`i-${k++}`}>{renderInlineMarkdown(match[4], depth + 1)}</em>);
    } else if (match[5] !== undefined) {
      out.push(
        <span
          key={`c-${k++}`}
          style={{
            fontFamily: 'var(--font-sans)',
            fontSize: '0.92em',
            background: 'var(--bg-stone)',
            padding: '1px 5px',
            borderRadius: 4,
          }}
        >
          {match[5]}
        </span>
      );
    }
    last = regex.lastIndex;
  }

  if (last < cleaned.length) {
    out.push(cleaned.slice(last));
  }
  return out.length === 1 ? out[0] : out;
}

export function renderMarkdownBlocks(raw: string): React.ReactNode {
  if (!raw) return null;
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let paraBuf: string[] = [];
  let listBuf: string[] = [];
  let quoteBuf: string[] = [];
  let keySeq = 0;

  const flushPara = () => {
    if (paraBuf.length === 0) return;
    const text = paraBuf.join(' ').trim();
    paraBuf = [];
    if (text) {
      blocks.push(
        <p key={`p-${keySeq++}`} style={{ margin: '0 0 12px' }}>
          {renderInlineMarkdown(text)}
        </p>
      );
    }
  };

  const flushList = () => {
    if (listBuf.length === 0) return;
    const items = [...listBuf];
    listBuf = [];
    blocks.push(
      <ul
        key={`ul-${keySeq++}`}
        style={{
          margin: '4px 0 12px',
          paddingLeft: 18,
          display: 'grid',
          gap: 5,
        }}
      >
        {items.map((it, idx) => (
          <li key={idx}>{renderInlineMarkdown(it)}</li>
        ))}
      </ul>
    );
  };

  const flushQuote = () => {
    if (quoteBuf.length === 0) return;
    const text = quoteBuf.join(' ').trim();
    quoteBuf = [];
    if (text) {
      blocks.push(
        <blockquote
          key={`q-${keySeq++}`}
          style={{
            margin: '8px 0 12px',
            padding: '6px 0 6px 12px',
            borderLeft: '2px solid #C9B99F',
            color: 'var(--ink-secondary)',
            fontStyle: 'italic',
          }}
        >
          {renderInlineMarkdown(text)}
        </blockquote>
      );
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushPara();
      flushList();
      flushQuote();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      flushList();
      flushQuote();
      blocks.push(
        <h4
          key={`h-${keySeq++}`}
          style={{
            fontFamily: 'var(--font-serif)',
            fontSize: 16.5,
            fontWeight: 500,
            color: 'var(--ink-primary)',
            margin: '14px 0 6px',
          }}
        >
          {renderInlineMarkdown(headingMatch[1])}
        </h4>
      );
      continue;
    }

    const bulletMatch = trimmed.match(/^[-•]\s+(.+)$/);
    if (bulletMatch) {
      flushPara();
      flushQuote();
      listBuf.push(bulletMatch[1]);
      continue;
    }

    const quoteMatch = trimmed.match(/^>\s*(.+)$/);
    if (quoteMatch) {
      flushPara();
      flushList();
      quoteBuf.push(quoteMatch[1]);
      continue;
    }

    flushList();
    flushQuote();
    paraBuf.push(trimmed);
  }

  flushPara();
  flushList();
  flushQuote();

  return blocks;
}
