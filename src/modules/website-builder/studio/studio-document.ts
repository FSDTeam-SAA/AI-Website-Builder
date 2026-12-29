import { previewDocument, type NavigationItem, type StudioDesign, type WebsitePage } from "@/lib/kora/client";

const KIT = "/*kora-kit*/";
export const hasKit = (css: string) => css.includes(KIT);
export const parseHtml = (html: string) => new DOMParser().parseFromString(html, "text/html");
export const elements = (doc: Document) => [...doc.body.querySelectorAll("*:not(script):not(style)")];
export const sectionRoot = (doc: Document) => doc.querySelector("main") || doc.body;
/** Gaps such as [Your phone number] that the owner still has to fill in. */
export const gaps = (html: string) => (parseHtml(html).body.textContent || "").match(/\[[^\][]{2,80}\]/g) || [];
export const sectionName = (element: Element | undefined) =>
  (element?.querySelector("h1,h2,h3")?.textContent || element?.textContent || "This part").trim().slice(0, 40) || "This part";

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
/** Same markup as kitHeader() in the backend, so the editor shows the menu visitors will get. */
export function headerHtml(name: string, design: StudioDesign, pages: WebsitePage[], menu: NavigationItem[]) {
  const links = menu.filter((item) => item.visible).map((item) => {
    const page = pages.find((entry) => entry._id === item.pageId);
    return page ? `<a href="./${escape(page.slug)}">${escape(item.label)}</a>` : "";
  }).join("");
  const brand = design.logo ? `<img src="${escape(design.logo)}" alt="${escape(name)}">` : escape(name);
  return `<header class="k-nav"><a class="k-brand" href="./home">${brand}</a><nav class="k-menu">${links}</nav></header>`;
}

/**
 * The website runs in a sandboxed frame without access to the builder. Only this fixed, editor-owned script may run in it
 * (nonce CSP), and it talks to the builder through token-checked messages.
 */
export function studioDocument({ html, css, header, token, origin, editable, scrollY }: {
  html: string; css: string; header: string; token: string; origin: string; editable: boolean; scrollY: number;
}) {
  const script = `<script nonce="${token}">(()=>{
    const editable=${JSON.stringify(editable)},origin=${JSON.stringify(origin)};
    const chrome=el=>!!el.closest('[data-kora-chrome]');
    const nodes=()=>[...document.body.querySelectorAll('*:not(script):not(style)')].filter(el=>!chrome(el));
    const root=()=>[...document.querySelectorAll('main')].find(el=>!chrome(el))||document.body;
    const send=data=>parent.postMessage({...data,scope:'kora-studio',token:'${token}'},origin);
    const leaf=el=>el.children.length===0&&!['IMG','BR','HR'].includes(el.tagName)&&!!el.textContent.trim();
    const sectionOf=el=>{const top=root();while(el&&el.parentElement!==top)el=el.parentElement;return el&&!chrome(el)?el:null};
    const sectionIndex=el=>{const section=sectionOf(el);return section?[...root().children].filter(item=>!['SCRIPT','STYLE'].includes(item.tagName)&&!chrome(item)).indexOf(section):-1};
    const style=document.createElement('style');
    style.textContent='[data-kora-on]{outline:3px solid #7c6cf0!important;outline-offset:-3px!important}[data-kora-pick]{outline:2px dashed #7c6cf0!important;outline-offset:4px!important}[data-kora-hover]{outline:2px solid #7c6cf066!important;outline-offset:-2px!important}[contenteditable]{outline:3px solid #16a34a!important;outline-offset:4px!important;cursor:text}';
    document.head.appendChild(style);
    const clear=name=>document.querySelectorAll('['+name+']').forEach(el=>el.removeAttribute(name));
    let editing=null;
    function pick(el){
      clear('data-kora-on');clear('data-kora-pick');
      const section=sectionOf(el);if(section)section.setAttribute('data-kora-on','');
      if(el!==section)el.setAttribute('data-kora-pick','');
      send({type:'select',index:nodes().indexOf(el),section:sectionIndex(el),tag:el.tagName.toLowerCase(),leaf:leaf(el),href:el.getAttribute('href')||''});
    }
    function edit(el){
      if(!editable||editing||!el||!leaf(el))return;
      const before=el.textContent,index=nodes().indexOf(el);editing=el;
      el.setAttribute('contenteditable','plaintext-only');el.focus();getSelection().selectAllChildren(el);
      const finish=save=>{if(editing!==el)return;editing=null;el.removeAttribute('contenteditable');const text=el.textContent.trim();
        if(!save||!text||text===before){el.textContent=before;return}send({type:'text',index,text:text.slice(0,3000)})};
      el.addEventListener('blur',()=>finish(true),{once:true});
      el.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='Enter'){event.preventDefault();el.blur()}if(event.key==='Escape')finish(false)});
    }
    document.addEventListener('click',event=>{
      const target=event.target;if(!(target instanceof Element)||target===editing)return;
      const link=target.closest('a');if(link)event.preventDefault();
      if(chrome(target)){const match=/^\\.?\\/?([a-z0-9-]+)$/.exec(link?.getAttribute('href')||'');if(match)send({type:'navigate',slug:match[1]});return}
      if(editable&&target!==document.body&&target!==document.documentElement&&target!==root())pick(target);
    },true);
    document.addEventListener('dblclick',event=>{if(event.target instanceof Element&&!chrome(event.target)){event.preventDefault();edit(event.target)}},true);
    document.addEventListener('mouseover',event=>{if(!editable||!(event.target instanceof Element))return;clear('data-kora-hover');sectionOf(event.target)?.setAttribute('data-kora-hover','')});
    document.addEventListener('mouseleave',()=>clear('data-kora-hover'));
    document.addEventListener('keydown',event=>{
      if(editing)return;
      if(event.key==='Escape'){clear('data-kora-on');clear('data-kora-pick');send({type:'clear'})}
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();send({type:event.shiftKey?'redo':'undo'})}
    });
    window.addEventListener('message',event=>{
      if(event.source!==parent||event.origin!==origin||event.data?.token!=='${token}')return;
      if(event.data.type==='edit')edit(nodes()[event.data.index]);
      if(event.data.type==='clear'){clear('data-kora-on');clear('data-kora-pick')}
      if(event.data.type==='show'){const el=[...root().children].filter(item=>!chrome(item))[event.data.section];if(el){el.scrollIntoView({block:'center'});pick(el)}}
    });
    let waiting=false;
    addEventListener('scroll',()=>{if(waiting)return;waiting=true;setTimeout(()=>{waiting=false;send({type:'scroll',y:scrollY})},120)});
    scrollTo(0,${Math.max(0, Math.round(scrollY))});
    addEventListener('load',()=>scrollTo(0,${Math.max(0, Math.round(scrollY))}));
    send({type:'ready'});
  })();</script>`;
  return previewDocument(html, css)
    .replace("default-src 'none';", `default-src 'none'; script-src 'nonce-${token}';`)
    .replace("<body>", () => `<body>${header ? `<div data-kora-chrome>${header}</div>` : ""}`)
    .replace("</body>", () => `${script}</body>`);
}
