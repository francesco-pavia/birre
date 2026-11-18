import { EventsScreen } from "@/components/events-screen";
import { PageHeading } from "@/components/ui";

export default function EventsPage() {
  return <><PageHeading eyebrow="PIANI DEL GRUPPO" title="Eventi" action={<button className="button button-dark" type="button">＋ Crea evento</button>}/><EventsScreen/></>;
}
