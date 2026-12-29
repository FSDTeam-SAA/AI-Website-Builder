"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Copy, ExternalLink, FileText, ImageIcon, Link2, Loader2, Monitor, MoreHorizontal, Palette, Pencil, Plus, Redo2, Rocket, Smartphone, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { koraRequest, type StudioDesign, type StudioInfo, type Website, type WebsiteAsset, type WebsiteNavigation, type WebsitePage } from "@/lib/kora/client";
import { StudioKora, type Target } from "./studio-kora";
import { StudioPublish } from "./studio-publish";
import { StudioStart } from "./studio-start";
import { PicturePicker, ThemeCards, UploadButton, VoiceButton } from "./studio-parts";
import { elements, gaps, hasKit, headerHtml, parseHtml, sectionName, sectionRoot, studioDocument } from "./studio-document";

type Tab = "kora" | "add" | "pages" | "design" | "photos";
const tabs = [
  { id: "kora", label: "Kora", icon: Sparkles }, { id: "add", label: "Add", icon: Plus }, { id: "pages", label: "Pages", icon: FileText },
  { id: "design", label: "Design", icon: Palette }, { id: "photos", label: "Photos", icon: ImageIcon },
] as const;
type Selection = { index: number; section: number; tag: string; leaf: boolean; href: string };
export type StudioMenu = "websites" | "history" | "releases" | "settings" | "board" | "pages" | "download" | "advanced" | "signout";
type Props = {
  site: Website; pages: WebsitePage[]; page: WebsitePage | null; html: string; css: string; busy: string; dirty: boolean; canWrite: boolean; canUndo: boolean; canRedo: boolean; error: string;
  onChange: (html: string, css: string) => void; onUndo: () => void; onRedo: () => void; onSave: () => Promise<WebsitePage | null>;
  onPage: (page: WebsitePage) => void; onApplied: (page: WebsitePage) => void; onPages: (pages: WebsitePage[], open?: WebsitePage) => void;
  onBusy: (label: string) => void; onError: (error: unknown) => void; onDismissError: () => void; onPublished: () => Promise<void>; onMenu: (item: StudioMenu) => void;
};

export function WebsiteStudio(props: Props) {
  const { site, pages, page, html, css, busy, canWrite, onError, onBusy, onSave, onPage } = props;
  const [info, setInfo] = useState<StudioInfo | null>(null), [design, setDesign] = useState<StudioDesign | null>(null), [menu, setMenu] = useState<WebsiteNavigation["items"]>([]);
  const [tab, setTab] = useState<Tab>("kora"), [phone, setPhone] = useState(() => typeof window !== "undefined" && window.innerWidth <= 900), [selected, setSelected] = useState<Selection | null>(null);
  const [replacing, setReplacing] = useState<number | null>(null), [linking, setLinking] = useState(false), [focusKey, setFocusKey] = useState(0), [notice, setNotice] = useState(""), [publishing, setPublishing] = useState(false);
  const [newPage, setNewPage] = useState(""), [pageWishes, setPageWishes] = useState("");
  const stage = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null), scroll = useRef(0), reveal = useRef<number | null>(null);
  const [width, setWidth] = useState(1000), [height, setHeight] = useState(700);
  const working = !!busy, editable = canWrite && !working, siteId = site._id;

  const load = useCallback(() => {
    setInfo(null);
    koraRequest<StudioInfo>(`websites/${siteId}/studio`).then((data) => { setInfo(data); setDesign(data.design); }).catch(onError);
  }, [siteId, onError]);
  useEffect(load, [load]);
  const pageKey = pages.map((item) => `${item._id}:${item.title}`).join("|");
  useEffect(() => {
    if (!pageKey) return;
    let active = true;
    koraRequest<WebsiteNavigation>(`websites/${siteId}/navigation`).then((data) => { if (active) setMenu(data.items); }).catch((error) => { if (active) onError(error); });
    return () => { active = false; };
  }, [siteId, pageKey, onError]);
  const hasPage = !!page && !!info;
  useEffect(() => {
    if (!stage.current) return;
    const observer = new ResizeObserver(([entry]) => { setWidth(entry.contentRect.width); setHeight(entry.contentRect.height); });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [hasPage]);
  // Every change saves itself shortly after the owner stops. A failed version is not retried until it changes or the owner asks.
  const [failed, setFailed] = useState("");
  useEffect(() => {
    if (!props.dirty || !canWrite || working || failed === html + css) return;
    const timer = window.setTimeout(() => void onSave().then((saved) => setFailed(saved ? "" : html + css)), 1200);
    return () => window.clearTimeout(timer);
  }, [props.dirty, failed, canWrite, working, html, css, onSave]);
  useEffect(() => { setSelected(null); setReplacing(null); setLinking(false); }, [html, css, page?._id]);
  useEffect(() => { scroll.current = 0; }, [page?._id]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 6000); return () => window.clearTimeout(timer); }, [notice]);

  // A string, so background saves (which renew `pages`) never reload the preview while someone is typing in it.
  const header = design && hasKit(css) ? headerHtml(site.name, design, pages, menu) : "";
  const token = useMemo(() => typeof crypto === "undefined" ? "server" : crypto.randomUUID().replace(/-/g, ""),
    // Every rendered document gets its own message token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [html, css, canWrite, header, page?._id]);
  const documentHtml = useMemo(() => studioDocument({
    html, css, token, editable: canWrite, scrollY: scroll.current, origin: typeof window === "undefined" ? "http://localhost" : window.location.origin,
    header,
  }), [html, css, token, canWrite, header]);
  const tell = useCallback((message: Record<string, unknown>) => frame.current?.contentWindow?.postMessage({ ...message, token }, "*"), [token]);

  function update(change: (doc: Document) => void, nextCss = css) {
    if (!editable) return;
    const doc = parseHtml(html);
    change(doc);
    props.onChange(doc.body.innerHTML, nextCss);
  }
  useEffect(() => {
    function receive(event: MessageEvent) {
      const data = event.data;
      if (event.source !== frame.current?.contentWindow || data?.scope !== "kora-studio" || data.token !== token) return;
      if (data.type === "scroll" && Number.isFinite(data.y)) scroll.current = data.y;
      else if (data.type === "ready" && reveal.current !== null) { tell({ type: "show", section: reveal.current }); reveal.current = null; }
      else if (data.type === "clear") setSelected(null);
      else if (data.type === "undo") { if (editable) props.onUndo(); }
      else if (data.type === "redo") { if (editable) props.onRedo(); }
      else if (data.type === "navigate" && typeof data.slug === "string") { const next = pages.find((item) => item.slug === data.slug); if (next) void openPage(next); }
      else if (data.type === "select" && Number.isInteger(data.index) && Number.isInteger(data.section)) {
        setSelected({ index: data.index, section: data.section, tag: String(data.tag), leaf: data.leaf === true, href: String(data.href || "") });
        setReplacing(null); setLinking(false);
      } else if (data.type === "text" && Number.isInteger(data.index) && typeof data.text === "string") update((doc) => {
        const element = elements(doc)[data.index];
        if (element && !element.children.length) element.textContent = data.text.slice(0, 3000);
      });
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  });

  async function openPage(next: WebsitePage) {
    if (working || next._id === page?._id) return;
    if (props.dirty && !(await onSave())) return;
    onPage(next);
  }
  async function leave(action: () => void) { if (props.dirty && !(await onSave())) return; action(); }
  const name = useMemo(() => selected && typeof DOMParser !== "undefined" ? sectionName(sectionRoot(parseHtml(html)).children[selected.section]) : "", [selected, html]);
  const target: Target = selected && selected.section >= 0 ? { index: selected.section, name } : null;
  const clear = () => { setSelected(null); tell({ type: "clear" }); };
  function part(action: "up" | "down" | "copy" | "remove") {
    if (!selected || selected.section < 0) return;
    const at = selected.section;
    // Keep the moved or copied part in view after the preview reloads.
    if (action !== "remove") reveal.current = action === "up" ? at - 1 : at + 1;
    update((doc) => {
      const list = sectionRoot(doc).children, element = list[at];
      if (!element) return;
      if (action === "remove") element.remove();
      if (action === "up") list[at - 1]?.before(element);
      if (action === "down") list[at + 1]?.after(element);
      if (action === "copy") { const copy = element.cloneNode(true) as Element; [copy, ...copy.querySelectorAll("[id]")].forEach((node) => node.removeAttribute("id")); element.after(copy); }
    });
    if (action === "remove") setNotice("Removed. Use Undo to bring it back.");
  }
  const count = useMemo(() => typeof DOMParser === "undefined" ? 0 : sectionRoot(parseHtml(html)).children.length, [html]);
  async function addSection(type: string) {
    onBusy("Adding your section");
    try {
      const section = await koraRequest<{ html: string; css: string }>(`websites/${siteId}/section`, "POST", { type });
      const doc = parseHtml(html), root = sectionRoot(doc), piece = parseHtml(section.html).body.firstElementChild;
      if (!piece) return;
      const at = selected && selected.section >= 0 ? selected.section + 1 : root.lastElementChild?.classList.contains("k-cta") ? root.children.length - 1 : root.children.length;
      root.insertBefore(doc.importNode(piece, true), root.children[at] || null);
      reveal.current = at;
      // Pages made before the design kit keep their own look; only the section styles are added.
      props.onChange(doc.body.innerHTML, hasKit(css) ? css : `${css}\n${section.css.replace(/^body\{.*\}$/m, "")}`);
      setNotice("Added. Click it to change it.");
    } catch (error) { onError(error); } finally { onBusy(""); }
  }
  function placePicture(asset: WebsiteAsset) {
    const alt = asset.name.replace(/\.[a-z]+$/i, "");
    if (replacing !== null) {
      const index = replacing;
      update((doc) => { const old = elements(doc)[index]; if (!old) return; if (old.tagName === "IMG") { old.setAttribute("src", asset.file.url); old.setAttribute("alt", alt); } else { const img = doc.createElement("img"); img.src = asset.file.url; img.alt = alt; old.replaceWith(img); } });
      setTab("kora");
    } else {
      const at = selected?.section ?? -1;
      update((doc) => {
        const img = doc.createElement("img"), root = sectionRoot(doc), section = at >= 0 ? root.children[at] : null;
        img.src = asset.file.url; img.alt = alt; img.className = "kora-inserted-image";
        if (section) (section.querySelector(".k-in") || section).appendChild(img); else root.appendChild(img);
      }, hasKit(css) || css.includes(".kora-inserted-image{") ? css : `${css}\n.kora-inserted-image{display:block;max-width:100%;height:auto;margin:24px auto}`);
      reveal.current = at >= 0 ? at : count;
      setNotice("Picture added.");
    }
  }
  async function changeDesign(patch: { theme?: string; logoId?: string | null }) {
    if (!design) return;
    onBusy("Changing the look of your website");
    try {
      if (props.dirty && !(await onSave())) return;
      const result = await koraRequest<{ pages: WebsitePage[]; design: StudioDesign }>(`websites/${siteId}/design`, "POST", { theme: patch.theme || design.theme, ...(patch.logoId !== undefined ? { logoId: patch.logoId } : {}) });
      setDesign(result.design);
      props.onPages(result.pages);
    } catch (error) { onError(error); } finally { onBusy(""); }
  }
  async function addPage(input: { page?: string; title?: string; wishes?: string }) {
    onBusy("Kora is writing your new page");
    try {
      if (props.dirty && !(await onSave())) return;
      const result = await koraRequest<{ page: WebsitePage; usedAI: boolean }>(`websites/${siteId}/add-page`, "POST", input);
      props.onPages([...pages, result.page], result.page);
      setNewPage(""); setPageWishes("");
      setNotice(result.usedAI ? "Your new page is ready." : "Kora's writing service is busy, so I added a simple page you can fill in.");
    } catch (error) { onError(error); } finally { onBusy(""); }
  }
  // The page open in the editor may be newer than the saved list.
  const todo = useMemo(() => typeof DOMParser === "undefined" ? [] : pages.map((item) => ({ page: item, count: gaps(item._id === page?._id ? html : item.html).length })).filter((item) => item.count), [pages, page?._id, html]);
  const live = site.status === "published" && site.publicSlug;
  const picture = !!selected && (selected.tag === "img" || (selected.leaf && typeof DOMParser !== "undefined" && !!elements(parseHtml(html))[selected.index]?.classList.contains("k-empty")));
  const frameWidth = phone ? 390 : Math.max(1180, width), scale = Math.min(1, width / frameWidth);

  const menuItems: [StudioMenu, string][] = [["history", "Earlier versions of this page"], ["releases", "Live versions and taking the site offline"], ["pages", "Page settings and Google texts"], ["board", "Comments"], ["download", "Download website"], ["settings", "Website settings"], ["advanced", "Advanced editor"], ["signout", "Sign out"]];
  return (
    <div className="ws">
      <header className="ws-top">
        <button className="ws-icon" aria-label="All websites" title="All websites" disabled={working} onClick={() => leave(() => props.onMenu("websites"))}><ArrowLeft size={18} /></button>
        <strong className="ws-name">{site.name}</strong>
        {page && info && <>
          <span className="ws-state" role="status">{working ? <><Loader2 size={14} className="kw-spin" /> {busy}…</> : props.dirty ? (failed === html + css ? <button onClick={() => { props.onDismissError(); setFailed(""); }}>Not saved. Try again</button> : "Saving…") : <><Check size={14} /> Saved</>}</span>
          <div className="ws-tools">
            <button className="ws-icon" aria-label="Undo" title="Undo" disabled={!editable || !props.canUndo} onClick={props.onUndo}><Undo2 size={18} /></button>
            <button className="ws-icon" aria-label="Redo" title="Redo" disabled={!editable || !props.canRedo} onClick={props.onRedo}><Redo2 size={18} /></button>
            <span className="ws-devices"><button className="ws-icon" aria-label="Computer view" title="Computer view" aria-pressed={!phone} onClick={() => setPhone(false)}><Monitor size={18} /></button><button className="ws-icon" aria-label="Phone view" title="Phone view" aria-pressed={phone} onClick={() => setPhone(true)}><Smartphone size={18} /></button></span>
            <DropdownMenu><DropdownMenuTrigger asChild><button className="ws-icon" aria-label="More" title="More" disabled={working}><MoreHorizontal size={18} /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">{menuItems.map(([id, label]) => <DropdownMenuItem key={id} onSelect={() => leave(() => props.onMenu(id))}>{label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
            {live && <a className="ws-live" href={`/site/${site.publicSlug}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> View live</a>}
            <button className="kw-primary ws-publish" disabled={!editable} onClick={() => leave(() => setPublishing(true))}><Rocket size={16} /> {live ? "Update live site" : "Publish"}</button>
          </div>
        </>}
      </header>
      {props.error && <div className="kw-error" role="alert"><span>{props.error}</span><button onClick={props.onDismissError}>OK</button></div>}
      {!info ? <div className="ws-loading">{props.error ? <button onClick={() => { props.onDismissError(); load(); }}>Try again</button> : <><Loader2 className="kw-spin" size={20} /> Opening your website…</>}</div>
        : !page ? <StudioStart key={siteId} site={site} info={info} busy={busy.startsWith("Kora is building")} canWrite={canWrite} onBusy={onBusy} onError={onError} onBuilt={(built, usedAI) => {
          props.onPages(built, built[0]); load();
          setNotice(usedAI ? "Your website is ready. Click anything to change it." : "Kora's writing service is busy, so I made a starter website from your business details. You can change everything.");
        }} />
        : <div className="ws-main">
          <nav className="ws-rail" aria-label="Website tools">{tabs.map((item) => <button key={item.id} aria-pressed={tab === item.id} onClick={() => { setTab(item.id); if (item.id !== "photos") setReplacing(null); }}><item.icon size={21} />{item.label}</button>)}</nav>
          <aside className="ws-panel" aria-label={tabs.find((item) => item.id === tab)?.label}>
            {tab === "kora" && <StudioKora siteId={siteId} page={page} target={target} busy={busy} canWrite={canWrite} focusKey={focusKey} todo={todo} canUndo={props.canUndo} onUndo={props.onUndo} onClearTarget={clear}
              onFlush={async () => props.dirty ? onSave() : page} onApplied={props.onApplied} onBusy={onBusy} onError={onError} onOpenPage={(next) => void openPage(next)} />}
            {tab === "add" && <div className="ws-panel-body"><div className="ws-panel-title"><h2>Add a section</h2></div><p className="ws-hint">{target ? <>It goes below <b>{target.name}</b>.</> : "Click a part of your website first to choose the place."}</p>
              <div className="ws-list">{info.sections.map((item) => <button key={item.id} disabled={!editable} onClick={() => addSection(item.id)}><Plus size={17} /><span><strong>{item.label}</strong><small>{item.hint}</small></span></button>)}</div></div>}
            {tab === "pages" && <div className="ws-panel-body"><div className="ws-panel-title"><h2>Your pages</h2></div>
              <div className="ws-list">{pages.map((item) => <button key={item._id} aria-pressed={item._id === page._id} disabled={working} onClick={() => openPage(item)}><FileText size={17} /><span><strong>{item.title}</strong></span></button>)}</div>
              <h3>Add a page</h3>
              <div className="ws-chips">{info.pages.filter((item) => !pages.some((entry) => entry.slug === item.id)).map((item) => <button key={item.id} disabled={!editable} onClick={() => addPage({ page: item.id })}><Plus size={15} />{item.label}</button>)}</div>
              <form className="ws-stack" onSubmit={(event) => { event.preventDefault(); void addPage({ title: newPage, wishes: pageWishes }); }}>
                <label>Or name your own page<input required maxLength={60} value={newPage} placeholder="Wedding offers" onChange={(event) => setNewPage(event.target.value)} /></label>
                <div className="ws-talk"><textarea aria-label="What should be on the page?" rows={2} maxLength={2000} value={pageWishes} placeholder="What should be on it?" onChange={(event) => setPageWishes(event.target.value)} /><VoiceButton onText={(text) => setPageWishes((current) => `${current} ${text}`.trim())} onError={onError} /></div>
                <button className="ws-wide" disabled={!editable || !newPage.trim()}><Sparkles size={16} /> Create page with Kora</button>
              </form></div>}
            {tab === "design" && design && <div className="ws-panel-body"><div className="ws-panel-title"><h2>Style</h2></div><p className="ws-hint">Changes your whole website at once. Your texts and photos stay.</p>
              <ThemeCards themes={info.themes} value={design.theme} disabled={!editable} onPick={(theme) => changeDesign({ theme })} />
              <h3>Logo</h3>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {design.logo && <div className="ws-logo"><img src={design.logo} alt="Your logo" /><button disabled={!editable} onClick={() => changeDesign({ logoId: null })}>Remove</button></div>}
              <UploadButton siteId={siteId} className="ws-wide" disabled={!editable} onError={onError} onUploaded={(asset) => void changeDesign({ logoId: asset._id })}><ImageIcon size={17} /> {design.logo ? "Change logo" : "Upload logo"}</UploadButton></div>}
            {tab === "photos" && <PicturePicker siteId={siteId} title={replacing !== null ? "Choose the new picture" : "Photos"} hint={replacing !== null ? "Click a photo to use it here." : target ? `Click a photo to add it to “${target.name}”.` : "Click a photo to add it to the page."} busy={working} canWrite={canWrite} onPick={placePicture} onClose={replacing !== null ? () => { setReplacing(null); setTab("kora"); } : undefined} onBusy={onBusy} onError={onError} />}
          </aside>
          <section className="ws-canvas" aria-label="Your website">
            <div className={`ws-stage ${phone ? "is-phone" : ""}`} ref={stage}>
              <iframe ref={frame} title={`${page.title} preview`} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={documentHtml} style={{ width: frameWidth, height: height / scale, transform: `scale(${scale})`, left: Math.max(0, (width - frameWidth * scale) / 2) }} />
              {working && <div className="ws-veil" />}
            </div>
            {selected && editable && <div className="ws-bar" role="toolbar" aria-label="Change this part">
              <button className="kw-primary" onClick={() => { setTab("kora"); setFocusKey((value) => value + 1); }}><Sparkles size={15} /> Ask Kora</button>
              {picture ? <button onClick={() => { setReplacing(selected.index); setTab("photos"); }}><ImageIcon size={15} /> {selected.tag === "img" ? "Change picture" : "Add picture"}</button> : selected.leaf && <button onClick={() => tell({ type: "edit", index: selected.index })}><Pencil size={15} /> Edit text</button>}
              {selected.tag === "a" && <button aria-expanded={linking} onClick={() => setLinking(!linking)}><Link2 size={15} /> Link</button>}
              {target && <>
                <button className="ws-icon" aria-label="Move up" title="Move up" disabled={target.index === 0} onClick={() => part("up")}><ArrowUp size={16} /></button>
                <button className="ws-icon" aria-label="Move down" title="Move down" disabled={target.index >= count - 1} onClick={() => part("down")}><ArrowDown size={16} /></button>
                <button className="ws-icon" aria-label="Copy" title="Copy" onClick={() => part("copy")}><Copy size={16} /></button>
                <button className="ws-icon" aria-label="Remove" title="Remove this part" onClick={() => part("remove")}><Trash2 size={16} /></button>
              </>}
              <button className="ws-icon" aria-label="Close" title="Close" onClick={clear}><X size={16} /></button>
              {linking && <LinkForm pages={pages} href={selected.href} onError={onError} onSave={(href) => update((doc) => elements(doc)[selected.index]?.setAttribute("href", href))} />}
            </div>}
            {notice && !selected && <p className="ws-notice" role="status">{notice}</p>}
          </section>
        </div>}
      {publishing && <StudioPublish site={site} pages={pages} todo={todo} onClose={() => setPublishing(false)} onPublished={props.onPublished} onOpenPage={(next) => void openPage(next)} />}
    </div>
  );
}

function LinkForm({ pages, href, onSave, onError }: { pages: WebsitePage[]; href: string; onSave: (href: string) => void; onError: (error: unknown) => void }) {
  const current = pages.find((item) => `./${item.slug}` === href);
  const [choice, setChoice] = useState(current ? href : "other"), [custom, setCustom] = useState(current ? "" : href);
  return (
    <form className="ws-link" onSubmit={(event) => {
      event.preventDefault();
      if (choice !== "other") return onSave(choice);
      const value = custom.trim(), phone = /^\+?[\d\s()/-]{5,}$/.test(value), mail = /^[^\s@/:]+@[^\s@]+\.[^\s@]+$/.test(value);
      const link = phone ? `tel:${value.replace(/[^\d+]/g, "")}` : mail ? `mailto:${value}` : /^(https?:\/\/|tel:|mailto:|#)/i.test(value) ? value : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value) ? `https://${value}` : "";
      if (link) onSave(link); else onError(new Error("Enter a web address, an email address or a phone number."));
    }}>
      <select aria-label="Where should it go?" value={choice} onChange={(event) => setChoice(event.target.value)}>{pages.map((item) => <option key={item._id} value={`./${item.slug}`}>{item.title}</option>)}<option value="other">Phone, email or web address</option></select>
      {choice === "other" && <input aria-label="Phone, email or web address" maxLength={500} value={custom} onChange={(event) => setCustom(event.target.value)} />}
      <button className="kw-primary">Save</button>
    </form>
  );
}
