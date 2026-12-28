import { connection } from "next/server";
import { NavigationProgress } from "@/components/site/navigation-progress";
import { SkipLink } from "@/components/site/skip-link";

// The team panel's own frame: nothing of the public site around it (no header, footer, vine or
// sparks). A route group of its own, not a condition in (app)/layout: a layout is kept while
// moving between its pages, so arriving from the profile menu would bring the header along.
// Rendered on each request, so its scripts carry the request's CSP nonce (src/proxy.ts).
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <>
      <NavigationProgress />
      <SkipLink />
      <div id="conteudo" tabIndex={-1} className="outline-none">
        {children}
      </div>
    </>
  );
}
