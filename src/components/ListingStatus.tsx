import { Pill } from "./ui";
const map = {
  pending_review: ["Em revisão", "pending"], published: ["Publicado", "ok"], rejected: ["Rejeitado", "danger"],
  paused: ["Pausado", "muted"], sold: ["Vendido", "muted"],
} as const;
export function ListingStatus({ status }: { status: keyof typeof map }) {
  const [label, tone] = map[status];
  return <Pill tone={tone}>{label}</Pill>;
}
