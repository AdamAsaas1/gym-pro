# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary: Instagram followers of @asaas_pro.** They tap the link in bio on a phone, from Tanger or anywhere in Morocco, and want to see a supplement, its price and how to get it, then order in a few taps without creating an account.
- **Members of ASAAS Club (the gym, Boukhalef, Tanger).** They order online and pick up at the gym, or are pointed to the shop by the coaches.
- Staff (reception, superadmin) use the same React app behind login to manage products, orders and members; that is a separate Operate surface.

## Product Purpose
ASAASpro is the online shop of a real gym. It sells sports nutrition (proteins, gainers, creatine, pre-workouts, vitamins) and accessories. Success = an Instagram visitor understands the offer and places an order (cash on delivery or pickup), and the order reaches staff by Telegram.

## Positioning
The shop belongs to a gym with coaches and a physical address in Tanger: products are chosen by the gym's coaches, pickup at the gym is free, and the same team answers on WhatsApp. A generic online supplement store cannot truthfully claim the gym, the coaches or the pickup counter.

## Operating Context
- Traffic comes from Instagram stories/posts and WhatsApp shares of product links (/shop/p/{id}-{slug}, with server-rendered OG previews).
- Payment: cash on delivery everywhere in Morocco; card payment (CMI) not available yet.
- Delivery: Tanger 20 DH (24 h), other cities 35 DH (2–3 days); free from an amount set in "Réglages boutique" (currently 1000 DH); free pickup at the gym.
- Orders can also be sent through WhatsApp. Order tracking page by order number.

## Capabilities and Constraints
- React (Vite) app in gym-pro; public shop is `src/pages/Shop.jsx`; FastAPI backend renders SEO HTML for /shop and product pages, then React replaces it.
- Products have photos (served by URL), categories, variants (flavours, sizes, colours) with stock, promo prices.
- Functions that must survive any redesign: search sheet, sorting and filters, favourites and recently viewed, quick add and quantity stepper, cart drawer with free-delivery progress and shaker upsell, checkout, WhatsApp order, share links, order tracking, floating WhatsApp button.
- Languages: French and Arabic (RTL) with the FR / ع switch.
- Mobile-first: most visitors are on phones on 4G.

## Brand Commitments
- Shop name **ASAASpro**; the gym is **ASAAS Club** on Google (the database settings still say "ASAAS GYM").
- Keep the ASAAS logo (green triangle mark on black).
- Brand colours: black #0e0f0c and lime #c6f135, as on the Instagram promo visuals. The user rejected vivid violet/pink.
- The user found the previous white storefront "trop blanc / vide", "comme les autres", with products not shown off.

## Evidence on Hand
- Real product photos (packshots on white) for the catalogue, about 51 products.
- Real gym facts: address Boukhalef, Tanger 90000; Google Maps link https://maps.app.goo.gl/EMsmbFxAEeuiEE3a8.
- No customer reviews, ratings, sales counts, certifications or partner brands: never invent them.

## Product Principles
1. The gym is the proof: show that a real club with coaches stands behind the shop.
2. Price, delivery cost and payment method are always clear before ordering.
3. Ordering stays fast on a phone: no account, few fields, WhatsApp as an alternative.
4. Arabic is a first-class version, not a translation afterthought.
5. Only true claims.

## Accessibility & Inclusion
- Full RTL layout in Arabic.
- Readable on small phones (360 px) in bright daylight; tap targets sized for thumbs.
