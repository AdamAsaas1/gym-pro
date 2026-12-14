// The Christmas offer: its end and which products belong to it (see XmasRack).
// Midnight, 31 December, in Morocco (UTC+1). After it, the Christmas space leaves the shop.
export const XMAS_END = Date.parse('2027-01-01T00:00:00+01:00');
export const xmasOn = (now = Date.now()) => now < XMAS_END;
// The season's pieces: clothing on promo.
export const isXmasItem = (p) => p.category === 'clothing' && p.promo > 0 && p.promo < p.price;
