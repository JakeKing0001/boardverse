import { CONTACT_EMAIL } from '../../lib/contact';

export default function ContactLink() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="break-words font-semibold text-[var(--bv-primary)] underline underline-offset-4">
      {CONTACT_EMAIL}
    </a>
  );
}
