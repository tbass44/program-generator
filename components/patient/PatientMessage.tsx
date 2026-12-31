import Link from 'next/link';

interface PatientMessageProps {
  text: string;
  className?: string;
}

// Render only Markdown-style inline links. React escapes all text, and links are
// limited to MyCare product-support pages or HTTPS destinations.
export function PatientMessage({ text, className = '' }: PatientMessageProps) {
  const parts = text.split(/(\\[[^\\]]+\\]\\([^\\s)]+\\))/g);

  return (
    <p className={`whitespace-pre-wrap ${className}`}>
      {parts.map((part, index) => {
        const match = part.match(/^\\[([^\\]]+)\\]\\(([^\\s)]+)\\)$/);
        if (!match) return <span key={index}>{part}</span>;

        const [, label, href] = match;
        if (/^\\/product-support\\/[0-9a-f-]{36}$/i.test(href)) {
          return <Link key={index} href={href} className="text-teal-700 underline underline-offset-2">{label}</Link>;
        }
        if (/^https:\\/\\//i.test(href)) {
          return <a key={index} href={href} target="_blank" rel="noopener noreferrer" className="text-teal-700 underline underline-offset-2">{label}</a>;
        }
        return <span key={index}>{label}</span>;
      })}
    </p>
  );
}
