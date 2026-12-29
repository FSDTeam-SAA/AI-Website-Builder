"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { koraRequest, type StudioInfo, type Website, type WebsiteAsset, type WebsitePage } from "@/lib/kora/client";
import { ThemeCards, UploadButton, VoiceButton } from "./studio-parts";

const steps = ["Your business", "Style", "Pages", "Photos"];
/** Four short steps; Kora then builds the whole website in one go. */
export function StudioStart({ site, info, busy, canWrite, onBusy, onError, onBuilt }: {
  site: Website; info: StudioInfo; busy: boolean; canWrite: boolean; onBusy: (label: string) => void; onError: (error: unknown) => void; onBuilt: (pages: WebsitePage[], usedAI: boolean) => void;
}) {
  const { business } = info;
  const [step, setStep] = useState(0);
  const [about, setAbout] = useState(business.about);
  const [language, setLanguage] = useState(info.design.language);
  const [contact, setContact] = useState(business.contact);
  const [theme, setTheme] = useState(info.design.theme);
  const [pages, setPages] = useState(["home", "services", "about", "contact", "legal"]);
  const [wishes, setWishes] = useState("");
  const [photos, setPhotos] = useState<WebsiteAsset[]>([]);
  const [logo, setLogo] = useState<WebsiteAsset | null>(null);
  const known = [business.services.length && `${business.services.length} services with prices`, business.hasHours && "your opening hours", (contact.phone || contact.email) && "your contact details"].filter(Boolean) as string[];
  async function build() {
    onBusy("Kora is building your website");
    try {
      const result = await koraRequest<{ pages: WebsitePage[]; usedAI: boolean }>(`websites/${site._id}/build`, "POST", {
        about, wishes, theme, language, pages, contact, imageIds: photos.map((item) => item._id), ...(logo ? { logoId: logo._id } : {}),
      });
      onBuilt(result.pages, result.usedAI);
    } catch (error) { onError(error); } finally { onBusy(""); }
  }
  if (busy) return (
    <section className="ws-building" role="status">
      <div className="kw-orb"><Sparkles size={34} /></div>
      <h2>Kora is building your website</h2>
      <p>Writing your texts and putting {pages.length} pages together. This usually takes a minute or two. Please keep this page open.</p>
      <Loader2 className="kw-spin" size={26} />
    </section>
  );
  return (
    <section className="ws-start">
      <ol className="ws-steps">{steps.map((label, index) => <li key={label} className={index === step ? "is-now" : index < step ? "is-done" : ""} aria-current={index === step ? "step" : undefined}><span>{index < step ? <Check size={14} /> : index + 1}</span>{label}</li>)}</ol>
      <form onSubmit={(event) => { event.preventDefault(); if (step < 3) setStep(step + 1); else void build(); }}>
        {step === 0 && <>
          <h2>Tell Kora about {business.name}</h2>
          <p className="ws-lead">Write it like you would tell a new customer.</p>
          <div className="ws-field">
            <label htmlFor="ws-about">What do you do, and what makes you special?</label>
            <div className="ws-talk">
              <textarea id="ws-about" rows={4} maxLength={1200} value={about} placeholder="We are a family-run hair salon in Berlin. We take our time for every customer…" onChange={(event) => setAbout(event.target.value)} />
              <VoiceButton onText={(text) => setAbout((current) => `${current} ${text}`.trim().slice(0, 1200))} onError={onError} />
            </div>
          </div>
          {known.length > 0 && <p className="ws-known"><Check size={16} /> Kora already knows {known.join(", ").replace(/, ([^,]*)$/, " and $1")}.</p>}
          <div className="ws-two">
            <label>Phone on the website<input type="tel" maxLength={40} value={contact.phone} onChange={(event) => setContact({ ...contact, phone: event.target.value })} /></label>
            <label>Email on the website<input type="email" maxLength={160} value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })} /></label>
            <label>Address<input maxLength={240} value={contact.address} onChange={(event) => setContact({ ...contact, address: event.target.value })} /></label>
            <label>Website language<select value={language} onChange={(event) => setLanguage(event.target.value)}>{info.languages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          </div>
        </>}
        {step === 1 && <>
          <h2>Pick a style you like</h2>
          <p className="ws-lead">You can change it any time with one click.</p>
          <ThemeCards themes={info.themes} value={theme} onPick={setTheme} />
        </>}
        {step === 2 && <>
          <h2>Which pages do you need?</h2>
          <p className="ws-lead">We picked the usual ones. You can add more later.</p>
          <div className="ws-chips">{info.pages.map((item) => {
            const on = pages.includes(item.id);
            return <button key={item.id} type="button" aria-pressed={on} disabled={item.required} onClick={() => setPages(on ? pages.filter((id) => id !== item.id) : [...pages, item.id])}>{on && <Check size={16} />}{item.label}</button>;
          })}</div>
          {pages.includes("legal") && <p className="ws-hint">The legal notice uses your company details. Please have it checked before you go live.</p>}
          <div className="ws-field">
            <label htmlFor="ws-wishes">Anything special? (optional)</label>
            <div className="ws-talk">
              <textarea id="ws-wishes" rows={3} maxLength={2000} value={wishes} placeholder="Mention that we also do home visits…" onChange={(event) => setWishes(event.target.value)} />
              <VoiceButton onText={(text) => setWishes((current) => `${current} ${text}`.trim())} onError={onError} />
            </div>
          </div>
        </>}
        {step === 3 && <>
          <h2>Add your logo and photos</h2>
          <p className="ws-lead">Real photos work best. No photos yet? Just skip this.</p>
          <div className="ws-two">
            <div className="ws-drop"><strong>Logo</strong>
              {logo ? <Thumb asset={logo} onRemove={() => setLogo(null)} /> : <UploadButton siteId={site._id} className="ws-wide" onUploaded={setLogo} onError={onError}><ImagePlus size={18} /> Upload logo</UploadButton>}
            </div>
            <div className="ws-drop"><strong>Photos</strong>
              {photos.length > 0 && <div className="ws-thumbs">{photos.map((item) => <Thumb key={item._id} asset={item} onRemove={() => setPhotos((current) => current.filter((entry) => entry !== item))} />)}</div>}
              {photos.length < 12 && <UploadButton siteId={site._id} multiple className="ws-wide" onUploaded={(asset) => setPhotos((current) => [...current, asset].slice(0, 12))} onError={onError}><ImagePlus size={18} /> Upload photos</UploadButton>}
            </div>
          </div>
        </>}
        <footer>
          {step > 0 ? <button type="button" onClick={() => setStep(step - 1)}><ArrowLeft size={17} /> Back</button> : <span />}
          <button className="kw-primary" disabled={!canWrite}>{step < 3 ? <>Next <ArrowRight size={17} /></> : <><Sparkles size={17} /> Build my website</>}</button>
        </footer>
      </form>
    </section>
  );
}
export function Thumb({ asset, onRemove }: { asset: WebsiteAsset; onRemove: () => void }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="ws-thumb"><img src={asset.file.url} alt={asset.name} /><button type="button" aria-label={`Remove ${asset.name}`} onClick={onRemove}><X size={13} /></button></span>;
}
