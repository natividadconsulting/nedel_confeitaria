---
name: nedel-prices
description: Sync the Nedel ordering site's prices (and menu items) with the bakery's WhatsApp Business catalog - read every catalog image through WhatsApp Web in Chrome, diff against src/data/menu.ts, check the first build's decisions so nothing intentional gets undone, update code + PROJECT_NOTES, push, and verify every category on the live site. Use when Thaisa or Roseli says prices changed ("update the prices on the link", "my mom changed prices", "the catalog changed"), when a new kit or promo appears in the catalog, or for /nedel-prices.
---

# Nedel price sync

The source of truth for prices is the **Nedel WhatsApp Business catalog** (+55 51 997508060). The prices are printed
**inside the product images**; the listing text only carries a price for a few products. The site's prices live in
`src/data/menu.ts` (one file) and are documented in `PROJECT_NOTES.md` → "Pricing Confirmations", "Tier prices per
category" and "Pelotine Rules".

Never update from one screenshot. "Multiple things changed" means read the whole catalog.

## 1. Read the whole catalog (WhatsApp Web in Chrome)

> 2026-12-30: the WhatsApp Web linked in Jonas's Chrome is now his personal account, not Nedel's. Re-link Nedel's
> (her phone: Dispositivos conectados → Conectar um dispositivo; WhatsApp allows 4 linked devices, so one may need to
> be removed first) before reading the catalog, and never open or read other chats.

1. Load the Chrome tools in one ToolSearch call (tabs_context_mcp, tabs_create_mcp, navigate, computer, javascript_tool,
   tabs_close_mcp). Open `https://web.whatsapp.com/`. If it shows a QR code, stop and ask Jonas to log in (never work
   around a login). Dismiss any "What's new" popup.
2. Open the **Nedel** chat → shop icon in the chat header → the catalog list opens in the right panel.
   (The public `wa.me/c/5551997508060` link shows "Page Not Found" in a browser. The desktop app works only with
   foreground clicks, and its screenshots are too small to read reliably.)
3. Install these helpers with javascript_tool (the viewport is larger than the screenshot frame, so open products by
   name rather than by coordinates):

```js
window.__pimgs=()=>[...document.querySelectorAll('img')].map((i,n)=>{const r=i.getBoundingClientRect();return {n,x:Math.round(r.x),y:Math.round(r.y),rw:Math.round(r.width),w:i.naturalWidth,h:i.naturalHeight}}).filter(o=>o.x>=1150&&o.rw>250&&o.y<500);
window.__hide=()=>document.getElementById('__ov')?.remove();
window.__place=(items,wid=840)=>{let o=document.getElementById('__ov');if(!o){o=document.createElement('div');o.id='__ov';document.body.appendChild(o);}o.style.cssText='position:fixed;inset:0;z-index:99999;background:#fff;overflow:hidden';o.innerHTML='';const all=document.querySelectorAll('img');items.forEach(([n,x,y])=>{const s=all[n];const im=document.createElement('img');im.src=s.src;im.style.cssText=`position:absolute;left:${x}px;top:${y}px;width:${wid}px`;o.appendChild(im);});return 'ok'};
window.__open=async(name,idx=0)=>{__hide();if([...document.querySelectorAll('span,div')].some(e=>e.children.length==0&&e.textContent.trim()=='Details'&&e.getBoundingClientRect().x>1150)){document.querySelector('[aria-label="Back"]')?.click();await new Promise(r=>setTimeout(r,1200));}const els=[...document.querySelectorAll('span')].filter(e=>e.children.length==0&&e.textContent.trim()==name&&e.getBoundingClientRect().x>1150);if(!els[idx])return 'notfound '+els.length;els[idx].scrollIntoView();els[idx].click();await new Promise(r=>setTimeout(r,2500));return {title:[...document.querySelectorAll('span,div')].filter(e=>e.getBoundingClientRect().x>1150&&e.children.length==0&&e.textContent.trim().length>2).slice(0,5).map(e=>e.textContent.trim()),imgs:__pimgs()}};
'ok'
```

4. List the products (from the catalog list view):
   `[...document.querySelectorAll('[role="listitem"]')].filter(e=>e.getBoundingClientRect().x>1150).map(e=>e.innerText.replace(/\n/g,' | '))`.
   Some names repeat (two "TORTAS ESPECIAIS"); open the second with `__open(name, 1)`.
5. For **every** product: `await __open('<name>')` gives the carousel images (`n` = index). Show them full size with
   `__place([[n,0,0],[n2,860,0]], 840)` (two side by side; stack short ones with a y offset), take a screenshot at
   scale 1, and read every price. Products have 1-7 images; photo-only and filling-list images have no prices, but
   look at each one anyway (a new kit or promo can hide in the carousel, e.g. the Christmas kit inside
   "kits salgados com torta"). Run `__hide()` before going back.
6. Write the readings down as a table: product → item → each / 50 / 100 / 100 com pelotines.

## 2. Diff, then check intent before changing anything

1. Compare the table against `src/data/menu.ts`: the shared tiers at the top (`SALGADOS_TRAD_BULK`,
   `SALGADOS_ESP_BULK`, `SALGADOS_DIF_BULK`, `DOCES_TRAD_BULK`, tortas sizes), the kits, Torta Fria, Quiches,
   per-unit items (`unitPrice`), and kit descriptions.
   Then compare **items**, not just prices: dump the site's item list with
   `npx --yes tsx -e 'import {categories} from "./src/data/menu.ts"; for (const c of categories){console.log("## "+c.name); for (const p of c.products) console.log("- "+p.name, p.flavors??"", p.fillings??"", p.description??"")}'`
   and check, category by category, every item name and spelling, flavor list, filling list and kit composition
   against the catalog images (Bolos are photos with captions; a price written on a photo can be a known exception).
   Note what is on the site but missing from the catalog, and the reverse.
2. Before changing a value, check that it wasn't a deliberate exception. Read `PROJECT_NOTES.md` ("Menu Data
   Confirmations", "Pelotine Rules", "Pricing Confirmations"), the project memory in
   `~/.claude-jonas/projects/-Users-jonas-nc-dev-clients-nedel-confeitaria/memory/`, and
   `git log -S'<old value>' -- src/data/menu.ts`. Known deliberate choices:
   - **Bolos Caseiros Especiais are all R$34,90** even though the Bolo Churros image says R$35 (Roseli, 2026-07-25).
   - **Pelotine:** Salgados Especiais, Diferenciados and Doces Tradicionais are `com-only` (the catalog price already
     includes it). Salgados Tradicionais 100un, Kits 1/2/3 and Kit Torta 2 have a sem/com toggle. Kit Torta 1 is
     com-only. When the catalog prints a com-pelotine price, set it as `priceWithPelotine` (the +4% formula is
     only a fallback). Kit Torta 2 com = sem + R$5 (Roseli, July). On the site (since 2026-12-29) Kit Torta 1 = "Kit Festa para 5 pessoas" and Kit Torta 2 = "Kit Festa para 10 pessoas" (ids kit1-com-torta / kit2-com-torta); there is no Kit de Natal.
   - Mini Cachorro Quente / Mini Hambúrguer sit in Salgados Especiais → Especialidades, per unit.
   - Tortas Doces = Tortas Tradicionais (no separate category).
   - The old catalog screenshots from the first build are in `menu_images/` (July 2026). Compare against them to
     tell a real price change apart from a value that was always different on the site.
3. Change only prices and items the catalog shows. Anything else (a site item missing from the catalog, a name that
   differs, a pelotine price the catalog doesn't print, a new promo kit) goes on a list for Roseli or Thaisa. Don't
   guess it into the site.

## 3. Update, ship, verify

1. Edit `src/data/menu.ts` (and `src/components/BandejaModal.tsx` only if tier logic changes). Then run
   `npx tsc --noEmit`, `npm run lint` and `npm run build`. If `node_modules` is missing, run `npm install` first.
2. Update every copy of the changed prices in the same pass: `PROJECT_NOTES.md` (tier table, pelotine rules,
   Pricing Confirmations; add a dated line saying the catalog was re-read) and `CLAUDE.md` (the category list).
   Then grep the old numbers again: `grep -n -E "<old values>" CLAUDE.md PROJECT_NOTES.md`.
3. Commit (`Prices from the WhatsApp catalog (MM-DD): ...`) and push to `main`. Vercel auto-deploys.
4. Verify live. Open `https://nedel-confeitaria-pedidos.vercel.app/` in Chrome and collect every category's prices:

```js
await new Promise(r=>setTimeout(r,1500)); const out={}; const btns=[...document.querySelectorAll('button')].filter(b=>/Tortas|Salgados|Doces|Quiches|Torta Fria|Bolos|Kits/.test(b.innerText)&&b.innerText.length<40); for(const b of btns){b.click(); await new Promise(r=>setTimeout(r,500)); const t=document.querySelector('main')?.innerText||document.body.innerText; out[b.innerText.trim()]=[...new Set(t.match(/R\$\s?[\d.,]+/g))].join(' ');} out
```

   Every number must match the catalog table, and none of the old numbers may remain. Close the tabs you opened.

## 4. Report

Lead with what's live, then give an old → new table, then the open questions for Roseli or Thaisa (one line each,
plain Portuguese-friendly wording if Jonas will forward them). Offer to put a short reply to Thaisa on the clipboard
(`clip-draft`, voice card).
