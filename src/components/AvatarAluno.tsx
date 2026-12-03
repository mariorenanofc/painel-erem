"use client";

import { useState } from "react";

const AVATAR_GRADIENTES = [
  "bg-gradient-to-br from-sky-500 to-indigo-600 border-sky-400/40",
  "bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400/40",
  "bg-gradient-to-br from-amber-500 to-orange-600 border-amber-400/40",
  "bg-gradient-to-br from-violet-500 to-fuchsia-600 border-violet-400/40",
  "bg-gradient-to-br from-rose-500 to-pink-600 border-rose-400/40",
  "bg-gradient-to-br from-cyan-500 to-blue-600 border-cyan-400/40",
];

export function extrairImagemUrl(val?: string | null): string {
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

function getIniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function getGradienteAvatar(nome: string): string {
  let hash = 0;
  for (let i = 0; i < nome.length; i += 1) {
    hash = (hash * 31 + nome.charCodeAt(i)) % AVATAR_GRADIENTES.length;
  }
  return AVATAR_GRADIENTES[Math.abs(hash) % AVATAR_GRADIENTES.length];
}

interface AvatarAlunoProps {
  src?: string | null;
  nome: string;
  sizeClass?: string;
  textClass?: string;
  borderClass?: string;
}

export default function AvatarAluno({
  src,
  nome,
  sizeClass = "w-8 h-8",
  textClass = "text-[11px]",
  borderClass = "border-slate-700",
}: AvatarAlunoProps) {
  const [falhou, setFalhou] = useState(false);
  const urlValida = extrairImagemUrl(src);

  if (!urlValida || falhou) {
    return (
      <div
        className={`${sizeClass} rounded-full border flex items-center justify-center ${textClass} font-black text-white shadow-inner shrink-0 ${getGradienteAvatar(nome)}`}
        title={nome}
      >
        {getIniciais(nome)}
      </div>
    );
  }

  return (
    <img
      src={urlValida}
      alt={nome}
      onError={() => setFalhou(true)}
      className={`${sizeClass} rounded-full object-cover border ${borderClass} shrink-0`}
    />
  );
}
