import React from 'react';

function renderInlineBoldRuns(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={idx} className="font-semibold text-[#141413]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

export function renderMarketProseBlocks(
  text?: string | null,
  paragraphClassName = 'text-base text-[#363532] leading-[1.75] break-words [overflow-wrap:anywhere]'
): React.ReactNode {
  const cleaned = (text || '').replace(/\r\n?/g, '\n').trim();
  if (!cleaned) return null;

  const blocks = cleaned
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 1 && lines[0].startsWith('### ')) {
      return (
        <h4
          key={idx}
          className="text-base sm:text-lg font-serif font-semibold text-[#141413] pt-1 break-words"
        >
          {lines[0].slice(4).trim()}
        </h4>
      );
    }

    if (lines.length === 1 && lines[0].startsWith('## ')) {
      return (
        <h3
          key={idx}
          className="text-lg sm:text-xl font-serif font-semibold text-[#141413] pt-2 break-words"
        >
          {lines[0].slice(3).trim()}
        </h3>
      );
    }

    // Handle multi-line blocks starting with a ## or ### heading line followed by prose
    if (lines.length > 1 && (lines[0].startsWith('## ') || lines[0].startsWith('### '))) {
      const isH4 = lines[0].startsWith('### ');
      const headingText = isH4 ? lines[0].slice(4).trim() : lines[0].slice(3).trim();
      const restLines = lines.slice(1);
      const isAllBullets = restLines.every((line) => /^[-*]\s+/.test(line));
      return (
        <div key={idx} className="space-y-2.5">
          {isH4 ? (
            <h4 className="text-base sm:text-lg font-serif font-semibold text-[#141413] pt-1 break-words">
              {headingText}
            </h4>
          ) : (
            <h3 className="text-lg sm:text-xl font-serif font-semibold text-[#141413] pt-2 break-words">
              {headingText}
            </h3>
          )}
          {isAllBullets ? (
            <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-[#363532] leading-[1.7]">
              {restLines.map((line, liIdx) => (
                <li key={liIdx}>{renderInlineBoldRuns(line.replace(/^[-*]\s+/, '').trim())}</li>
              ))}
            </ul>
          ) : (
            <p className={paragraphClassName}>
              {renderInlineBoldRuns(restLines.join(' '))}
            </p>
          )}
        </div>
      );
    }

    if (lines.every((line) => /^[-*]\s+/.test(line))) {
      return (
        <ul
          key={idx}
          className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-[#363532] leading-[1.7]"
        >
          {lines.map((line, liIdx) => (
            <li key={liIdx}>{renderInlineBoldRuns(line.replace(/^[-*]\s+/, '').trim())}</li>
          ))}
        </ul>
      );
    }

    if (lines.length === 1 && /^\*\*[^*]+\*\*$/.test(lines[0])) {
      return (
        <h3
          key={idx}
          className="text-base sm:text-lg font-serif font-semibold text-[#141413] pt-2 break-words"
        >
          {lines[0].slice(2, -2).trim()}
        </h3>
      );
    }

    return (
      <p key={idx} className={paragraphClassName}>
        {lines.map((line, lineIdx) => (
          <React.Fragment key={lineIdx}>
            {lineIdx > 0 && <br />}
            {renderInlineBoldRuns(line)}
          </React.Fragment>
        ))}
      </p>
    );
  });
}
