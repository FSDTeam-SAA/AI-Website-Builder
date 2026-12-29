"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink, Rocket, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { koraRequest, type Website, type WebsitePage } from "@/lib/kora/client";

/** One plain question before the website goes live, then the link to share. */
export function StudioPublish({ site, pages, todo, onClose, onPublished, onOpenPage }: {
  site: Website; pages: WebsitePage[]; todo: { page: WebsitePage; count: number }[]; onClose: () => void; onPublished: () => Promise<void>; onOpenPage: (page: WebsitePage) => void;
}) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [url, setUrl] = useState(""), [copied, setCopied] = useState(false);
  const live = site.status === "published";
  async function publish() {
    setBusy(true); setError("");
    try {
      const result = await koraRequest<{ url: string }>(`websites/${site._id}/publish`, "POST", { note: "Published from the simple builder", expectedPages: pages.map((item) => ({ id: item._id, version: item.__v })) });
      setUrl(new URL(result.url, window.location.origin).href);
      await onPublished();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Publishing did not work. Please try again."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="wh-dialog ws-dialog" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{url ? "Your website is live" : live ? "Update your live website?" : "Ready to go live?"}</DialogTitle>
          <DialogDescription>{url ? "Share this link with your customers." : live ? "Visitors will see your latest changes right away." : `All ${pages.length} pages will be visible to everyone.`}</DialogDescription>
        </DialogHeader>
        <div className="kw-app ws-dialog-body">
          {url ? <>
            <p className="ws-url"><Check size={18} /> <span>{url}</span></p>
            <footer>
              <button onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setError("Copying did not work. Select the link and copy it."))}><Copy size={16} /> {copied ? "Copied" : "Copy link"}</button>
              <a className="ws-open" href={url} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Open website</a>
            </footer>
          </> : <>
            {todo.length > 0 ? <div className="ws-todo"><strong><TriangleAlert size={15} /> Some details are still missing</strong><p>Visitors would see the text in [brackets]. Open a page to fill it in.</p>
              {todo.map((item) => <button key={item.page._id} disabled={busy} onClick={() => { onOpenPage(item.page); onClose(); }}>{item.page.title}<span>{item.count}</span></button>)}</div>
              : <p className="ws-known"><Check size={17} /> Everything is filled in.</p>}
            <footer><button disabled={busy} onClick={onClose}>Not yet</button><button className="kw-primary" disabled={busy} onClick={publish}><Rocket size={16} /> {busy ? "Going live…" : todo.length ? "Publish anyway" : live ? "Update live site" : "Publish"}</button></footer>
          </>}
          {error && <p className="wc-validation" role="alert">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
