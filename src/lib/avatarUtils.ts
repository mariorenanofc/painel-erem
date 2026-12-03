/**
 * Retorna a string caso seja uma URL de imagem válida ou Data URI segura (sem emojis ou placeholders).
 */
export function extrairImagemUrl(val: unknown): string {
  if (typeof val !== "string") return "";
  const s = val.trim();
  if (
    s.startsWith("https://") ||
    s.startsWith("http://") ||
    s.startsWith("data:image/") ||
    s.startsWith("/")
  ) {
    return s;
  }
  return "";
}
