# Connecting Nedel's Meta accounts to the Painel

Built 2026-12-29; waiting on the connection. Code: `src/lib/meta.ts`, `src/lib/metaDb.ts`, `src/lib/metaSummary.ts`,
`src/app/api/meta/sync` (daily, 09:00 UTC ≈ 6 AM Porto Alegre, `vercel.json`), `src/app/api/whatsapp/webhook`.
Everything is read-only at Meta: the Painel never posts, replies or changes anything on her accounts.

Facts checked on Meta's docs on 2026-12-29/30: Graph API v27.0. **System users** (developers.facebook.com/docs/
business-management-apis/system-users/overview, read 2026-12-30): the app and the system user must belong to the
**same business portfolio**; the app needs Marketing API **Standard Access**; Meta adds "Have the Meta app go through an
app review (and Business verification) for the permissions the system user wants access to"; Standard access allows
1 system user + 1 admin system user. So the never-expiring system-user token may be blocked until review/verification.
**Plan B (no review):** an app in development mode can use any permission for people who have a role on the app, so
Jonas (app admin) generates his own token in Graph API Explorer, exchanges it for a 60-day token, and a Page token
derived from it does not expire. Ads would then need a token refresh every ~60 days (calendar reminder at setup).
Both confirmed on Meta's pages 2026-12-30: Access Levels ("All Business, Consumer, and Gaming apps are automatically
approved for Standard Access for all permissions and features"; Standard Access permissions can be requested "from app
users who have a role on the requesting app") and Long-lived tokens ("Long-lived Page access token do not have an
expiration date"; the person "must have a role on the Page"). Since Business apps get Standard Access automatically,
Path A will probably work too; Meta's help also notes "Not all accounts have access to system users".

What we know about her accounts (public, 2026-12-30): Instagram **@nedelconfeitaria** (~4.4K followers, link in bio to
the site, so follower metrics work: they need 100+). **Two Facebook Pages**: "NEDEL Confeitaria." (~1.4K followers,
reviews 4.4) and "Nedel Confeitaria" (~440 followers, posts the same captions as Instagram, so Instagram is probably
connected to this one). **Confirmed 2026-12-30 in Meta's Ad Library advertiser search:** "Nedel Confeitaria"
(442, Product/service) is linked to @nedelconfeitaria (4.4K); "NEDEL Confeitaria." (@PadariaconfeitariacafeteriaNedel,
1.4K, Bakery) is linked to an old Instagram @nedelconfeitaria2010 (51 followers). So `META_PAGE_ID` = the "Nedel
Confeitaria" Page. No ads running on it now (Ad Library, all countries); Meta doesn't keep past non-political ads for
Brazil, so past boosts can't be seen. The Instagram API path we use needs the Instagram account connected to a Facebook Page.
Not known: whether she has a business portfolio (Meta Business Suite), who owns each Page, and whether she has an ad
account (boosting from the Instagram app creates one).

## Step 1: Roseli (≈ 5 min, phone or computer)

> Oi Roseli! Para o painel de pedidos mostrar os números do Instagram, do Facebook e dos anúncios, preciso de acesso
> de administrador às contas da Nedel no Meta:
> 1. Abra o app **Meta Business Suite** (ou business.facebook.com) com a conta que administra o Instagram da Nedel.
> 2. Toque em **Configurações** (⚙️) → **Pessoas** → **Adicionar pessoas**.
> 3. Coloque o meu e-mail e escolha **Acesso total**.
> 4. Marque as duas páginas do Facebook da Nedel, o Instagram @nedelconfeitaria e a conta de anúncios (se aparecer) e confirme.
> Se o Business Suite não abrir ou não mostrar "Pessoas", me manda um print da tela que eu te digo o próximo passo.
> Nada muda para os clientes nem para o seu WhatsApp.

## Step 2: Jonas (≈ 15-20 min, Claude walks it in Chrome)

1. Accept Roseli's invite. Check in Business Suite settings: is there a portfolio named for Nedel, which Page is
   connected to @nedelconfeitaria, is there an ad account.
2. **developers.facebook.com** → Create app → type **Business** → attach it to **Nedel's** portfolio.
   Copy the **App ID** and **App secret**.
3. Try **Path A** (system user, never expires): Nedel's portfolio → Users → System users → add "painel" (Admin) →
   assign the Page(s), Instagram and ad account (view/analyze) → Generate token for the app, expiry Never, permissions
   `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list`, `read_insights`,
   `ads_read`, `business_management`. If Meta refuses (review/verification needed), go to **Path B**: Graph API
   Explorer → this app → same permissions → Generate token → Access Token Tool → Extend (60 days).
4. Run `bash ~/nedel-meta-keys.sh` in cmux (token + app secret, hidden). Claude adds `META_IG_ID`, `META_PAGE_ID`
   (the Page connected to Instagram), `META_AD_ACCOUNT`, redeploys, runs the first pull, and on Path B puts a token
   renewal reminder on the calendar ~day 50.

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
- Re-read by Claude 2026-12-30 (Meta "Onboard WhatsApp Business app users", updated Dec 7, 2026): confirms the Tech
  Provider requirement, app 2.24.17+, broadcast lists disabled (existing ones read-only), and adds: on onboarding
  **all linked devices are unlinked** (she re-links them after), and the WhatsApp account stays in **her business
  portfolio**, so coexistence needs one. Catalog, labels, quick replies and away messages keep working.
Ask Roseli whether she uses broadcast lists (listas de transmissão) before going further.
WhatsApp facts (faq.whatsapp.com via search results, 2026-12-30): every WhatsApp / WhatsApp Business account allows
"up to four linked devices and one phone at a time"; more than 4 needs multi-agent (Meta Verified for Business). Not
known whether coexistence uses one of the four slots. Note: the WhatsApp Web in Jonas's Chrome is now his personal
account (seen 2026-12-30), not Nedel's, so `/nedel-prices` must re-link Nedel's (a free slot is needed).
Webhook fields to subscribe when it happens: `messages`, `smb_message_echoes` (her replies from the phone).
`WA_VERIFY_TOKEN` is set in Vercel (not secret; read it in Vercel → Settings → Environment Variables).
