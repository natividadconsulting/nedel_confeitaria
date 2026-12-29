# Project Notes — Nedel Confeitaria

## Overview

Custom ordering site for Confeitaria Nedel (Porto Alegre, RS, Brazil). Customers browse the menu, configure items, add to cart, fill in their info, and tap one button to send a pre-filled WhatsApp message to the bakery. No backend, no database, no payment processing (PIX is manual — customer sends proof via WhatsApp).

**Business WhatsApp:** +55 51 997508060  
**PIX key:** 51997508060 (phone number)  
**Live site:** nedel-confeitaria-pedidos.vercel.app

---

## Architecture

**Stack:** Next.js (App Router) · TypeScript · Tailwind CSS · Vercel

**Data flow:**
```
src/data/menu.ts
  → src/app/page.tsx (catalog + category tabs)
    → ProductModal or BandejaModal (item configuration)
      → CartContext (in-memory + localStorage)
        → CartSidebar (review)
          → src/app/checkout/page.tsx
            → buildWhatsAppMessage() → wa.me URL
```

Everything is client-side. There are no API routes, no server actions, no database calls. The entire menu lives in `src/data/menu.ts`.

---

## Product Types

Six product types defined in `src/types/index.ts`. The `type` field on each product drives which UI the modal renders.

| Type | Modal shows | Example |
|------|-------------|---------|
| `simple` | Price + qty stepper | Torta Fria, Quiches, Bolos |
| `kit` | Description + fixed price + qty stepper | Kit Salgado 1, 2, 3, Vegetariano |
| `kit-with-cake` | Description + filling picker + price | Kit Torta 1, Kit Torta 2 (on the site since 2026-12-29: Kit Festa para 5 / para 10 pessoas) |
| `cake` | Grouped size grid + optional filling/flavor picker | All Tortas |
| `bulk` | Tier selector (per unit / 50un / 100un) + optional qty stepper + optional pelotine toggle | All Salgados bulk, Doces Tradicionais |
| `per-unit` | Unit price + qty stepper + optional flavor picker | Doces Especiais, Salgados Lanche, Salgados Especiais (Especialidades) |

### `cake` — size picker detail
When product has `sizes` with a `group` field, the modal renders a grouped picker labeled **"Tipo e Tamanho"** with sections for each group (Torta Redonda, Torta Retangular (Chapinha), Torta Quadrada). Without groups (Tortas Sobremesa), it renders a plain 2-column grid.

The size stored in the cart includes the group name when present: `"Torta Quadrada · Pequena"` — not just `"Pequena"` — to avoid ambiguity in the WhatsApp message.

### `bulk` — quantity stepper logic
- If the selected tier has `quantity === 1` (Por unidade), a qty stepper appears so the customer can pick how many individual units they want.
- If the selected tier has `quantity > 1` (50un or 100un), no stepper — they're buying one lot of that one item. The notes field stays "Observações", and a line under it points to **Montar Sua Caixa** for mixing items (until 2026-11-07 the label changed to "Composição do lote", which wrongly suggested mixing other items into a single-item lot).
- Switching tiers resets quantity to 1.

---

## Cart Items

Each item added to the cart (`CartItem` type) has these fields:

| Field | Set by | Shows in WhatsApp |
|-------|--------|-------------------|
| `name` | Product name (sometimes modified to embed filling/pelotine) | Yes — item header |
| `size` | Selected size label (+ group for grouped cakes) | Yes — as detail line |
| `filling` | Selected filling (not set for `kit-with-cake`, embedded in name instead) | Yes |
| `flavor` | Selected flavor | Yes |
| `bulkLabel` | Tier label + optional pelotine suffix | Yes |
| `quantity` | Number of units / lots | Yes — `Nx R$X = R$Y` |
| `unitPrice` | Price per unit/lot (adjusted for pelotine if applicable) | Yes |
| `notes` | Free-text from the textarea | Yes — with 📝 prefix |
| `breakdown` | `[{ name, quantity }]` array from BandejaModal | Yes — each line indented |

---

## WhatsApp Message Format

`buildWhatsAppMessage()` in `src/app/checkout/page.tsx` builds the message string. Structure:

```
🎂 *Pedido - Confeitaria Nedel*

👤 *Nome:* [name]
📞 *Telefone:* [phone]
🏪 *Retirada no local*  OR  🚚 *Entrega:* [address]
💳 *Pagamento:* [method]
⏰ *Data/Horário preferido:* [date + time]  (only if filled)

*── ITENS DO PEDIDO ──*

• [item name]
  ↳ [size · filling · flavor · bulkLabel]
  ↳ [breakdown lines if BandejaModal item]
  ↳ Nx R$X,XX = R$Y,YY
  📝 [notes if any]

*TOTAL: R$X,XX*

_Chave PIX: 51997508060_  (only if PIX selected)
_Favor enviar comprovante após o pagamento._

📝 *Observações:* [general notes]  (only if filled)
```

Items with no size/filling/flavor/bulkLabel use the compact format: `• [name] — Nx R$X = R$Y`

---

## Montar Sua Caixa (BandejaModal)

A multi-item bulk builder shown as a banner at the top of eligible categories. Available for: Salgados Tradicionais, Salgados Especiais, Salgados Diferenciados, Doces Tradicionais.

**How it works:**
1. Customer picks box size: 50 or 100 units
2. A progress counter tracks total across all item steppers — you can't exceed the chosen size
3. Customer distributes units across products using `−` / `+` buttons or typing directly
4. "Adicionar ao Pedido" is disabled until the box is exactly full
5. The cart item stores: `name = "Caixa de [Category]"`, `bulkLabel = "100 unidades • sem pelotine"`, `breakdown = [{ name, quantity }]`

**Pelotine in BandejaModal:**
- Only shown for **Salgados Tradicionais at 100 unidades** (matches the same rule as the individual product modal)
- Switches between Sem Pelotine (R$130) and Com Pelotine (R$135, the catalog's own price, set as `priceWithPelotine` on the 100-unit tier; the 4% rounded-up surcharge is only the fallback when a tier has no `priceWithPelotine`)
- Switching to 50 units hides the toggle and resets to sem pelotine

**Tier prices per category:**
| Category | Per unit | 50un | 100un |
|----------|----------|------|-------|
| Salgados Tradicionais | R$1,40 | R$70,00 | R$130 (sem) / R$135 (com) |
| Salgados Especiais | R$1,55 | R$77,50 | R$145,00 |
| Salgados Diferenciados | R$2,10 | R$105,00 | R$175,00 |
| Doces Tradicionais | R$1,60 | R$80,00 | R$130,00 |

---

## Pelotine Rules

Pelotine is a chocolate coating applied to salgados and doces. The `pelotine` field on a product controls behavior:

| `pelotine` value | Behavior |
|-----------------|----------|
| `undefined` | Pelotine toggle shown only for salgados bulk at 100 units (Salgados Tradicionais). Price: the tier's `priceWithPelotine` (the catalog's own com price, R$135 since 2026-12-01); +4% rounded up to R$0,25 only when that field is missing. |
| `'sem-com'` | Toggle always shown regardless of quantity or type. Used on Kit Torta 2 and individual Kit Salgados 1/2/3. |
| `'com-only'` | Always com pelotine — no toggle. Price shown is already the com pelotine price. |

**Category-level pelotine:**
- **Salgados Tradicionais:** sem/com toggle at 100un only
- **Salgados Especiais:** all items `com-only`
- **Salgados Diferenciados:** all items `com-only`
- **Doces Tradicionais:** all items `com-only`
- **Kits 1/2/3:** `sem-com` toggle (sem = R$130, com = R$135)
- **Kit Vegetariano:** `com-only` (always R$143,75)
- ~~**Kit de Natal:** no pelotine choice, R$320~~ (removed 2026-12-29)
- **Kit Torta 1:** `com-only` (always R$167,00; was R$162,50 until 2026-12-01)
- **Kit Torta 2:** `sem-com` (sem = R$315, com = R$320)

---

## Checkout Form

Fields collected at checkout:

| Field | Required | Notes |
|-------|----------|-------|
| Nome completo | Yes | |
| WhatsApp | Yes | At least 10 digits (number with DDD) |
| Data preferida | Yes | Date input; today or later (`min` = today) |
| Horário preferido | Yes | Time input, stacked below date on mobile |
| Retirada / Entrega | Yes | If Entrega, address is required |
| Endereço | If entrega | Free text |
| Forma de pagamento | Yes | PIX + the card option that fits: Cartão na Retirada (pickup) or Cartão na Entrega (delivery). Switching pickup/delivery moves a card choice to the matching option. |
| Observações gerais | No | Appended at end of message |

"Confirmar Pedido" is disabled until every required field is valid; the line under it names what is still missing ("Falta preencher: WhatsApp com DDD, data e horário"). Tapping it builds the WhatsApp URL and shows a confirmation screen: for PIX, the key with a **Copiar chave** button and the amount; a green "Enviar pelo WhatsApp" button; and "← Voltar e alterar o pedido" (keeps the form). Tapping WhatsApp opens it, clears the cart, and redirects to the catalog after 1 second.

**Other customer-experience details (2026-11-07):** adding an item shows a short "Adicionado ao pedido: …" message above the cart bar (menu page only); quantities can be typed as well as stepped; "Com Pelotine" shows its extra cost; switching category returns to the top of the list; the box progress says "doces" in Doces Tradicionais. The cart is read from localStorage through `useSyncExternalStore` (no hydration mismatch; open tabs stay in sync), and checkout waits for it before showing "Nenhum item".

---

## Deployment

**Vercel project:** nedel-confeitaria-pedidos  
**GitHub repo:** natividadconsulting/nedel_confeitaria  
**Deploy:** Push to `main` → Vercel auto-builds. No CLI needed.  
**Vercel CLI:** Installed on Jonas's Mac (v58, `--scope jonasnatividad`); the Vercel MCP tools (`mcp__vercel__*`) also work for deployment inspection.

**Vercel Analytics:** Enabled. `@vercel/analytics` installed, `<Analytics />` added to `layout.tsx`. Data appears in the Vercel dashboard → Analytics tab.

**Order funnel (added 2026-12-04):** the checkout sends two virtual page views with `pageview()` from `@vercel/analytics` (free on Hobby; custom events would need Pro), so the dashboard's Pages panel shows a funnel: `/checkout` (opened the form) → `/checkout/confirmado` (pressed Confirmar Pedido) → `/checkout/whatsapp` (tapped the send-to-WhatsApp button). The last step is a tap, not proof the message was sent. Each WhatsApp tap also sends the customer back to `/` after 1 s, which adds one visit to `/`. Baseline before the funnel (Nov 4 to Dec 4): 124 visitors, 31 reached `/checkout`, 80% from Instagram.

**Nedel Insights (added 2026-12-29):** private dashboard at `https://jonasnatividad.xyz/natividadconsulting/nedel/` (behind Jonas's site login; family get access in `/admin`). `src/lib/track.ts` sends anonymous steps from the live host only (visit + source, product opened, box opened, added to cart, checkout, confirm, and the full item list on the WhatsApp tap) to `jonasnatividad.xyz/nedel/collect`. No names, phones or addresses (the collector drops any field it doesn't expect). Code and details: `nl_dev/infra/nedel-insights/CLAUDE.md`. Vercel Analytics stays on for visitor counts.

**Vercel Hobby Plan note:** All pages are fully static (no serverless functions). The only limit at risk is 100 GB bandwidth/month. When product photos are added: compress to <100 KB each, consider Cloudflare CDN to avoid hitting bandwidth cap.

---

## UI / Terminology Decisions

- **"Recheio" vs "Sabor":** Tortas Tradicionais and Tortas Especiais use **Sabor** as the picker label (products have `flavors` field, not `fillings`). The flavor IS the product — no generic "Torta Tradicional" with a filling picker.
- **Tortas Tradicionais & Especiais structure:** Each torta/sabor is its own top-level product card. Clicking opens a grouped size picker. 18 cards for Tradicionais, 8 for Especiais.
- **Tortas Sobremesa:** Each dessert type is its own card (Cheesecake, Pudim, etc.). All share 3 sizes (Mini/Pequena/Média). Cheesecake has a flavor picker (Ninho, Nutella, Doce de Leite).
- **Pelotine label:** Just "Pelotine" — no "(coperinha)" clarification.
- **Category tabs (2026-12-01):** phones and tablets get one swipeable row; at `lg` (1024px+) the tabs wrap and center (2 rows from ~1280px, 3 at 1024px). Before, 4 categories (Doces Gourmet, Doces Especiais, both Bolos) sat off-screen on desktop with no way to see them.
- **Bandeja → Caixa:** User-facing text uses "Caixa" and "Montar Sua Caixa". Internal component is still named `BandejaModal`.

---

## Store Hours and Lead Time (Thai, from memory, 2026-12-17)

- ~~Same-day orders are fine (no minimum lead time).~~ Superseded 2026-12-29: Roseli wants no same-day orders; checkout's earliest date is tomorrow.
- Pickup hours: Monday to Saturday 6:30 AM to 7:00 PM; Sunday 6:30 AM to 9:00 AM. (Thai said "6:30 AM & 7:00 PM"; read as a range, confirm if the site starts enforcing it.)
- No product photos for now (Thai, 2026-12-17).
- Sunday (Jonas, 2026-12-17): the shop itself is closed; only encomendas / online orders run on Sunday (pickup 6:30-9:00 AM per Thai).
- CONFLICT to settle with Roseli (2026-12-17): the Nedel WhatsApp Business profile (read 2026-12-17) lists Mon 9:00 AM-7:00 PM, Tue-Fri 6:30 AM-7:00 PM, Sat 6:30 AM-5:00 PM, Sun Closed. Thai's memory: Mon-Sat 6:30 AM-7:00 PM. Monday opening and Saturday closing differ; don't enforce times on the site until one is confirmed.
- Settled 2026-12-17 (Jonas): Saturday = 6:30 AM-5:00 PM (the WhatsApp profile is right). Sunday: store closed, online orders still allowed (pickup 6:30-9:00 AM per Thai). Monday (Jonas, same day): 6:30 AM-7:00 PM; the WhatsApp profile's 9:00 AM is wrong (Roseli may want to fix it in WhatsApp Business).
- FINAL hours (2026-12-17): Mon-Fri 6:30 AM-7:00 PM; Sat 6:30 AM-5:00 PM; Sun store closed, online orders only, pickup 6:30-9:00 AM. ~~Same-day orders OK.~~ No same-day orders since 2026-12-29 (earliest date = tomorrow).
- ~~Still to ask Roseli: whether Kit de Natal runs to New Year (board #279.6)~~ answered 2026-12-29: remove everything Natal. Still to ask: roughly how many orders came in through the site in December.

## Menu Data Confirmations

### Tortas Tradicionais — No filling picker
Each torta is its own product (Torta da Casa, Torta Delicata, etc.). There is no generic "Torta Tradicional" with a list of 16 recheios to pick from. CLAUDE.md's mention of "16 recheios" referred to the WhatsApp catalog, not the app structure.

### Stikadinho com Morango — Tortas Especiais
Confirmed via product photos: belongs in Tortas Especiais.

### Cachorrinho de Nata vs Cachorrinho de Massinha
Both exist as separate items in Salgados Tradicionais. "Cachorrinho de Meta" was a typo — correct name is **Cachorrinho de Nata**.

### Mini Cachorro Quente & Mini Hambúrguer
Belong in **Salgados Especiais** under "Especialidades" subcategory, per-unit only. Not in Salgados Lanche.

### Risoles Pricing
All Risoles use standard Salgados Tradicionais pricing (R$1,40/un · R$70/50un · R$130/100un). A separate RISOLES_BULK at R$1,25 was incorrect and removed.

### Salgados Tradicionais — Fritos Order
Confirmed order: Risoles de Presunto e Queijo → Enroladinho de Salsicha → Bolinha de Queijo → Croquete de Carne com Requeijão. (Croquete de Frango com Requeijão discontinued, Roseli via Thaisa 2026-12-01; Kibe Tradicional too.)

### Bolos category order
Bolos Tradicionais appears before Bolos Caseiros Especiais in the category tabs (ascending price: R$29,90 → R$34,90).

### Bolos Tradicionais
Seven items: Cenoura, Chocolate, Milho com Goiabada, Português de Creme, Português de Nozes, Laranja, Limão. All R$29,90 / 10 fatias. Bolo de Limão confirmed by Thaisa (2026-07-26).

### Bolos Caseiros Especiais
Four items: Ninho, Oreo, Paçoquinha, Churros. All R$34,90 / 10 fatias.

### Doces — No bulk pricing
Doces Gourmet and Doces Especiais do not have 50un/100un bulk pricing. They are sold per unit only.

---

## Kit Compositions

### Kit Torta 1 — Filling Options
Fillings: Branquinho e Brigadeiro, Marta Rocha.

### Kit Torta 1 — Salgado Breakdown
10 Empadinha Folhada · 10 Cachorrinho Folhado · 10 Pastel de Calabresa · 10 Risoles de Frango · 10 Risoles de Carne (50 total). Only comes **com pelotine**.

### Kit Torta 2 — Salgado Breakdown
20 Empadinha Folhada · 20 Cachorrinho Folhado · 20 Pastel de Calabresa · 20 Risoles de Frango · 20 Risoles de Carne (100 total). Sem or com pelotine.

---

## Pricing Confirmations

Re-read from the Nedel WhatsApp catalog on 2026-12-01 (every product image). Prices before that date were lower; see git history.

| Item | Price |
|------|-------|
| Kit Salgado 1 / 2 / 3 — sem pelotine | R$130,00 (100 un) |
| Kit Salgado 1 / 2 / 3 — com pelotine | R$135,00 (100 un; catalog shows sem only, com follows the salgados +R$5) |
| Kit Salgado Vegetariano — com pelotine | R$143,75 (100 un; Roseli sent the kit image 2026-12-01; was R$138,75) |
| Kit Torta 1 — com pelotine | R$167,00 (was R$162,50 until 2026-12-01) |
| Kit Torta 2 — sem pelotine | R$315,00 |
| Kit Torta 2 — com pelotine | R$320,00 (catalog shows R$315 only; +R$5 as before, unconfirmed) |
| Salgados Lanche (all except pizza) | R$12,00/un |
| Pizza Brotinho | R$15,00/un |
| Doces Gourmet | R$2,50/un (not in the catalog; confirmed by Roseli 2026-12-01) |
| Doces Especiais (panelinhas, trufas, etc.) | R$3,00/un |
| Mini Cupcake | R$4,50/un |
| Mini Quindim | R$2,00/un |
| Bolos Tradicionais (all 7) | R$29,90 / 10 fatias |
| Bolos Caseiros Especiais (all 4) | R$34,90 / 10 fatias |
| Quiches (6 flavors) | R$95,00 / 15 fatias |
| Torta Fria (all flavors) | R$95,00/un |
| Mini Cachorro Quente | R$2,75/un |
| Mini Hambúrguer | R$3,00/un |

---

## QA Status

Sections reviewed and confirmed accurate as of 2026-07-25. Prices, item names, flavors and kit contents re-checked against the full WhatsApp catalog on 2026-12-01 (`/nedel-prices`); open questions in `ACTION_ITEMS.md`:

- ✅ Kits
- ✅ Tortas Tradicionais
- ⬜ Tortas Especiais
- ✅ Tortas Sobremesa
- ✅ Torta Fria
- ✅ Quiches
- ✅ Salgados Tradicionais
- ✅ Salgados Especiais
- ✅ Salgados Diferenciados
- ✅ Salgados Lanche
- ✅ Doces Tradicionais
- ✅ Doces Gourmet
- ✅ Doces Especiais
- ✅ Bolos Caseiros Especiais
- ✅ Bolos Tradicionais

---

## What's Not Built

- Real payment processing (PIX is manual; card options are face-to-face)
- Order management dashboard for Roseli
- Delivery fee calculation
- Product photos (bandwidth note: compress to <100 KB when added)
- WhatsApp Business API for server-side order notifications (orders still sent by the customer manually)

## Ideas (not decided, not built)

Added 2026-12-01 (Jonas). Possible next things we could build for Nedel; nothing agreed with the family yet.

- **WhatsApp receptionist.** An assistant on the Nedel WhatsApp that answers the routine questions (menu, prices,
  flavors, sizes, hours, pickup or delivery), sends the ordering link, takes simple encomendas in the same format the
  site's checkout produces, and hands anything else to staff. It would read prices and items from `src/data/menu.ts`,
  so it never quotes a price the site doesn't have. To check before proposing it: the number runs on the WhatsApp
  Business app today, and an automated assistant needs the WhatsApp Business Platform (Cloud API); confirm what that
  means for the existing number and the catalog, and the per-conversation cost, from Meta's current docs.
- **Voice receptionist.** An AI that answers the bakery's phone in Portuguese for the same questions and orders,
  passing anything unusual to a person. The voice stack could be shared with the AI Call Center work in
  `nc_dev/services/ai_call_center/` (outbound interviews there, inbound calls here).
- **How they connect:** both would write orders into the order book planned on board #252 (encomendas with due date,
  sinal and status), so phone, WhatsApp and site orders land in one list for Roseli.
- **Before building:** ask Roseli and Thaisa which questions and orders take the most staff time (and how many calls
  and chats a day), and get Jonas's OK before any paid API (WhatsApp Platform, voice, model calls).

## 2026-12-29 changes (Roseli, voice note with Thai)
- No same-day orders: checkout's earliest date is tomorrow (any time of day); note under the date field.
- Everything "Natal" removed: Kit de Natal deleted (same contents as Kit Torta 2 and the same price as Kit Torta 2 com pelotine, R$320; Roseli: remove everything Natal).
- Kits named by people served (1 cento = 10 pessoas, meio cento = 5): Kit Torta 1 -> Kit Festa para 5 pessoas, Kit Torta 2 -> Kit Festa para 10 pessoas; Kit Salgado 1/2/3 + Vegetariano show "100 unidades · serve 10 pessoas". Ids unchanged. The WhatsApp catalog may still say Kit Torta 1/2: map them to these site names when syncing prices.
- Instagram orders: Roseli says they come through fine.
- 2026-12-29 (second voice note): customers in Salgados Tradicionais add flavors one by one at R$1,40 instead of using Montar Sua Caixa (Roseli: their problem; Jonas: no hover on phones, so the banner didn't look tappable). Live 9f098c8: white "Montar ›" button on the banner, "Misture os sabores que quiser" text, a tip with a Montar Sua Caixa button in a salgado's popup when "Por unidade" is picked, and a cart tip at 30+ loose units of one caixa category. Note: the box only saves money at 100 (R$1,30 each); 50 is the same R$1,40. Kit Festa names confirmed fine.
- 2026-12-29: prices did NOT change (Thai asked Roseli); the garbled "os preços mudaram" in the first voice note was nothing.
