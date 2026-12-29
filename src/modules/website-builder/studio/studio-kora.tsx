"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Send, Sparkles, Undo2, X } from "lucide-react";
import { koraRequest, type WebsiteAsset, type WebsiteMessage, type WebsitePage, type WebsiteProposal } from "@/lib/kora/client";
import { Thumb } from "./studio-start";
import { UploadButton, uploadPicture, VoiceButton } from "./studio-parts";

const pageIdeas = ["Make the text shorter and friendlier", "Add customer questions and answers", "Make this page look more premium", "Translate this page to German"];
const sectionIdeas = ["Rewrite this in a friendlier way", "Make this shorter", "Turn this into 3 cards", "Make this stand out more"];

export type Target = { index: number; name: string } | null;
export function StudioKora({ siteId, page, target, busy, canWrite, focusKey, todo, canUndo, onUndo, onClearTarget, onFlush, onApplied, onBusy, onError, onOpenPage }: {
  siteId: string; page: WebsitePage; target: Target; busy: string; canWrite: boolean; focusKey: number; todo: { page: WebsitePage; count: number }[]; canUndo: boolean;
  onUndo: () => void; onClearTarget: () => void; onFlush: () => Promise<WebsitePage | null>; onApplied: (page: WebsitePage) => void; onBusy: (label: string) => void; onError: (error: unknown) => void; onOpenPage: (page: WebsitePage) => void;
}) {
  const [messages, setMessages] = useState<WebsiteMessage[]>([]), [prompt, setPrompt] = useState(""), [pictures, setPictures] = useState<WebsiteAsset[]>([]);
  const [pending, setPending] = useState(""), [undoable, setUndoable] = useState("");
  const input = useRef<HTMLTextAreaElement>(null), end = useRef<HTMLDivElement>(null);
  const path = `websites/${siteId}/messages?pageId=${page._id}`, pageId = page._id;
  useEffect(() => {
    let active = true;
    setMessages([]); setUndoable("");
    koraRequest<WebsiteMessage[]>(path).then((data) => { if (active) setMessages(data); }).catch((error) => { if (active) onError(error); });
    return () => { active = false; };
  }, [path, pageId, onError]);
  useEffect(() => { if (focusKey) input.current?.focus(); }, [focusKey]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [messages, pending]);

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    const request = prompt.trim();
    if (!request || busy) return;
    setPending(request); setPrompt("");
    onBusy("Kora is working on it");
    try {
      const saved = await onFlush();
      if (!saved) throw new Error("Your last change could not be saved yet. Please try again.");
      const proposal = await koraRequest<WebsiteProposal>(`websites/${siteId}/proposals`, "POST", {
        pageId: saved._id, expectedVersion: saved.__v, prompt: request, ...(target ? { section: target.index } : {}), ...(pictures.length ? { imageIds: pictures.map((item) => item._id) } : {}),
      });
      const result = await koraRequest<{ page: WebsitePage | null }>(`websites/${siteId}/proposals/${proposal._id}/apply`, "POST", {});
      if (result.page) onApplied(result.page);
      setPictures([]); setUndoable(proposal._id);
      setMessages(await koraRequest<WebsiteMessage[]>(path));
    } catch (error) {
      setPrompt(request);
      onError(error);
    } finally { setPending(""); onBusy(""); }
  }
  async function paste(event: React.ClipboardEvent) {
    const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/"));
    if (!file) return;
    event.preventDefault();
    onBusy("Adding your picture");
    try { const asset = await uploadPicture(siteId, file); setPictures((current) => [...current, asset].slice(0, 4)); } catch (error) { onError(error); } finally { onBusy(""); }
  }
  return (
    <div className="ws-kora">
      <div className="ws-chat" aria-live="polite">
        {!messages.length && !pending && <div className="ws-hello"><Sparkles size={22} /><h2>What should I change?</h2><p>Type it, say it, or show me a picture. Click any part of your website to change only that part.</p></div>}
        {todo.length > 0 && !pending && <div className="ws-todo"><strong>Still to fill in</strong><p>Text in [brackets] is waiting for your real details.</p>{todo.map((item) => <button type="button" key={item.page._id} onClick={() => onOpenPage(item.page)}>{item.page.title}<span>{item.count}</span></button>)}</div>}
        {messages.map((message) => (
          <div key={message._id} className={`ws-message is-${message.role}`}>
            <p>{message.proposal_id?.summary?.length ? message.proposal_id.summary.join(" ") : message.content}</p>
            {message.proposal_id && message.proposal_id._id === undoable && canUndo && <button type="button" disabled={!!busy} onClick={() => { onUndo(); setUndoable(""); }}><Undo2 size={14} /> Undo this</button>}
          </div>
        ))}
        {pending && <><div className="ws-message is-user"><p>{pending}</p></div><div className="ws-message is-kora"><p><Loader2 size={15} className="kw-spin" /> Working on it. This can take up to a minute.</p></div></>}
        <div ref={end} />
      </div>
      <form className="ws-composer" onSubmit={submit}>
        {!prompt && !pending && <div className="ws-ideas">{(target ? sectionIdeas : pageIdeas).map((idea) => <button type="button" key={idea} disabled={!!busy || !canWrite} onClick={() => { setPrompt(idea); input.current?.focus(); }}>{idea}</button>)}</div>}
        <div className="ws-box">
          <span className={`ws-target ${target ? "is-part" : ""}`}>{target ? <>Only this part: <b>{target.name}</b><button type="button" aria-label="Change the whole page instead" onClick={onClearTarget}><X size={13} /></button></> : <>Whole page: <b>{page.title}</b></>}</span>
          {pictures.length > 0 && <div className="ws-thumbs">{pictures.map((item) => <Thumb key={item._id} asset={item} onRemove={() => setPictures((current) => current.filter((entry) => entry !== item))} />)}</div>}
          <textarea ref={input} rows={3} maxLength={6000} aria-label="Tell Kora what to change" placeholder="Tell Kora what to change…" value={prompt} disabled={!canWrite || !!pending} onPaste={paste}
            onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); } }} />
          <div className="ws-send">
            <UploadButton siteId={siteId} className="ws-icon" disabled={!!busy || !canWrite || pictures.length >= 4} onError={onError} onUploaded={(asset) => setPictures((current) => [...current, asset].slice(0, 4))}><ImagePlus size={18} /></UploadButton>
            <VoiceButton disabled={!!busy || !canWrite} onError={onError} onText={(text) => setPrompt((current) => `${current} ${text}`.trim())} />
            <button className="kw-primary" aria-label="Send to Kora" disabled={!!busy || !canWrite || !prompt.trim()}><Send size={16} /> Send</button>
          </div>
        </div>
      </form>
    </div>
  );
}
