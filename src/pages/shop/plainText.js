// Text leaving the page (WhatsApp messages, the share sheet): without the invisible bidi marks fmt() puts
// around prices (U+2066–U+2069 isolates, U+202A–U+202E embeddings), which some phones show as boxes or "?".
export const plainText = (text) => String(text ?? '').replace(/[\u2066-\u2069\u202A-\u202E]/g, '');
