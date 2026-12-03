/**
 * Utilitários de conformidade LGPD (Lei nº 13.709/2018) para minimização
 * e anonimização de dados pessoais de estudantes em contextos públicos.
 */

/**
 * Abrevia o nome completo para exibição pública protegida (ex: "KELLY NAIARA SILVA" -> "Kelly N.").
 */
export function abreviarNomeLGPD(nomeCompleto?: string | null): string {
  if (!nomeCompleto || !nomeCompleto.trim()) return "Estudante";
  const partes = nomeCompleto
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));

  if (partes.length <= 1) return partes[0] || "Estudante";
  const primeiro = partes[0];
  const segundo = partes[1];
  return `${primeiro} ${segundo.charAt(0).toUpperCase()}.`;
}

/**
 * Gera um identificador opaco determinístico para uso em keys de UI sem expor a matrícula escolar real.
 */
export function mascararMatricula(matricula: string): string {
  let hash = 5381;
  for (let i = 0; i < matricula.length; i += 1) {
    hash = (hash * 33) ^ matricula.charCodeAt(i);
  }
  return `std_${Math.abs(hash >>> 0).toString(36)}`;
}
