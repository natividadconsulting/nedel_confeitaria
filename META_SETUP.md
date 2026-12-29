# Connecting Nedel's Meta accounts to the Painel

Built 2026-12-29; waiting on the connection. Code: `src/lib/meta.ts`, `src/lib/metaDb.ts`, `src/lib/metaSummary.ts`,
`src/app/api/meta/sync` (daily, 09:00 UTC ≈ 6 AM Porto Alegre, `vercel.json`), `src/app/api/whatsapp/webhook`.
Everything is read-only at Meta: the Painel never posts, replies or changes anything on her accounts.

Facts checked on Meta's docs on 2026-12-29: Graph API v27.0. The app and the system user must be in the **same business
portfolio** (so the app is created inside Nedel's portfolio, not Natividad Consulting's). System users can get a token
that never expires. Reading your own accounts needs only standard access (no App Review).

## Step 1: Roseli (≈ 2 min, phone or computer)

> Oi Roseli! Para o painel de pedidos mostrar os números do Instagram, do Facebook e dos anúncios, preciso que você me
> adicione como administrador do negócio da Nedel no Meta:
> 1. Abra **business.facebook.com** (ou o app Meta Business Suite) e entre com a conta que administra a página da Nedel.
> 2. Toque em **Configurações** (⚙️) → **Pessoas** → **Adicionar pessoas**.
> 3. Coloque o meu e-mail e escolha **Acesso total** (administrador).
> 4. Marque a página do Facebook, o Instagram e a conta de anúncios da Nedel e confirme.
> Eu recebo um convite por e-mail e cuido do resto. Nada muda para os clientes nem para o seu WhatsApp.

(Her Instagram must be a Business or Creator account linked to the Page; if it isn't, the step-2 walkthrough says so.)

## Step 2: Jonas (≈ 15 min, Claude walks it in Chrome)

1. Accept the invite from Roseli.
2. **developers.facebook.com** → My Apps → Create app → type **Business** → business portfolio = **Nedel's**.
   Products: Instagram (Facebook Login path), Marketing API. Copy the **App ID** and **App secret**.
3. Nedel's portfolio → Settings → Users → **System users** → add "painel" (Admin) → **Assign assets**: the Page,
   the Instagram account, the ad account (view/analyze only).
4. On the system user → **Generate token** for the app, expiry **Never**, permissions: `instagram_basic`,
   `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list`, `read_insights`, `ads_read`,
   `business_management`.
5. Run `bash ~/nedel-meta-keys.sh` (Claude writes it) in cmux: it asks for the token and app secret (hidden) and
   saves them in Vercel as `META_TOKEN` and `META_APP_SECRET`. Claude adds the account IDs (`META_IG_ID`,
   `META_PAGE_ID`, `META_AD_ACCOUNT`), which are not secret.
6. Claude redeploys and runs the first pull; the Painel footer turns Instagram / Facebook / Anúncios to ✓.

## Step 3: WhatsApp (decision first; NOT ready to switch on)

What the code does once connected: Meta posts each message to `/api/whatsapp/webhook` (signature checked with the app
secret). It keeps only the message id, time, direction and the site's order code (`N-XXXX`, in every site order's
message since 2026-12-29). Never the phone, name or text.

Blockers found in Meta's coexistence docs (2026-12-29):
- Linking a number that stays on the WhatsApp Business phone app is done through **Embedded Signup by a Tech Provider or
  Solution Partner**: "You must already be a Solution Partner or Tech Provider." A business can't do it directly from
  its own app. Becoming a Tech Provider means business verification of the app's owner and Meta's review.
- After linking, on her phone app: **broadcast lists are turned off**, disappearing messages off in 1:1 chats,
  view-once and live location off; group chats aren't synced. Needs WhatsApp Business app 2.24.17+.
- Brazil support: not stated on the page read.
Ask Roseli whether she uses broadcast lists (listas de transmissão) before going further.
Webhook fields to subscribe when it happens: `messages`, `smb_message_echoes` (her replies from the phone).
`WA_VERIFY_TOKEN` is set in Vercel (not secret; read it in Vercel → Settings → Environment Variables).
