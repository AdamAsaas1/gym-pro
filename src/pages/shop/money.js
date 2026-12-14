import i18next from 'i18next';

// "1 700" — thousands grouped with a no-break space, decimals (if any) after a comma.
// U+00A0 is a number separator for the bidi algorithm, so "1 700" keeps its order in Arabic too.
export const amount = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const [int, dec] = Math.abs(v).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${v < 0 ? '-' : ''}${grouped}${dec !== '00' ? `,${dec}` : ''}`;
};

export const currency = () => (i18next.language === 'ar' ? 'درهم' : 'DH');

// The amount and its currency never split across lines, and stay isolated so they keep their
// order inside a sentence in the other direction. In Arabic the Moroccan dirham is written out.
export const money = (n) => (i18next.language === 'ar'
  ? `\u2067${amount(n)}\u00a0درهم\u2069`
  : `\u2066${amount(n)}\u00a0DH\u2069`);
