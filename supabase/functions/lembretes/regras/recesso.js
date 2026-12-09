// Recesso de fim de ano: de 20/12/2026 a 10/01/2027 ninguém é cobrado (decisão da instituição, 09/12/2026).
// Regras: (1) em dia de recesso nada aparece como vencido e não saem lembretes; (2) prazo marcado dentro do recesso
// vale como 11/01/2027, primeiro dia de cobrança; (3) a contagem de "venceu há N dias" não conta os dias do recesso.
export const RECESSO = { inicio: '2026-12-20', fim: '2027-01-10', retomada: '2027-01-11' };
const DIAS = 22; // 20/12 a 10/01, inclusive
const dif = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);

export const emRecesso = d => !!d && d >= RECESSO.inicio && d <= RECESSO.fim;
/** Prazo que vale para cobrança: o que cai no recesso passa para o primeiro dia depois dele. */
export const prazoCobravel = p => (emRecesso(p) ? RECESSO.retomada : p || '');
/** Está vencido para fins de cobrança? Nunca durante o recesso. */
export const vencido = (prazo, hoje) => !!prazo && !emRecesso(hoje) && prazoCobravel(prazo) < hoje;
/** Dias de atraso sem contar o recesso (prazo anterior a 20/12 e hoje depois de 10/01 descontam os 22 dias). */
export const diasVencido = (prazo, hoje) => {
  const n = dif(hoje, prazoCobravel(prazo));
  return Math.max(0, prazo < RECESSO.inicio && hoje > RECESSO.fim ? n - DIAS : n);
};
