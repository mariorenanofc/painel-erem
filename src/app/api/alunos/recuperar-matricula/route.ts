export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { dbAdmin } from "@/src/lib/firebaseAdmin";
import { getAlunosAtivosSnapshot } from "@/src/lib/cache";

function normalizarData(d?: string | null): string {
  if (!d) return "";
  const trimmed = d.trim();
  if (trimmed.includes("T")) return trimmed.split("T")[0];
  if (trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
  }
  if (trimmed.includes("-")) {
    const parts = trimmed.split("-");
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
    }
  }
  return trimmed;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      nome?: string;
      dataNasc?: string;
    };

    const nomeBuscado = String(body.nome || "").trim().toLowerCase();
    const dataNascDigitada = String(body.dataNasc || "").trim();

    if (!nomeBuscado || !dataNascDigitada || nomeBuscado.length < 6) {
      return NextResponse.json(
        { status: "erro", mensagem: "Informe seu nome (mínimo 6 letras) e data de nascimento." },
        { status: 400 }
      );
    }

    const dataNorm = normalizarData(dataNascDigitada);

    // Usa snapshot particionado em cache (evita .collection("alunos").get() aberto e preserva cota)
    const alunosSnapshot = (await getAlunosAtivosSnapshot(dbAdmin)) ?? [];
    let alunoEncontrado: { matricula: string; nome: string } | null = null;

    const palavrasBusca = nomeBuscado.split(/\s+/).filter((p) => p.length >= 2);

    for (const data of alunosSnapshot) {
      const nomeDoc = String(data.nome || "").toLowerCase();
      const dataDocNorm = normalizarData(String(data.dataNasc || ""));

      if (dataDocNorm !== dataNorm) continue;

      const correspondeTodasPalavras =
        palavrasBusca.length >= 2
          ? palavrasBusca.every((p) => nomeDoc.includes(p))
          : nomeDoc === nomeBuscado;

      if (correspondeTodasPalavras) {
        alunoEncontrado = {
          matricula: String(data.matricula || data.id || ""),
          nome: String(data.nome || "Estudante")
        };
        break;
      }
    }

    if (alunoEncontrado) {
      return NextResponse.json({
        status: "sucesso",
        matricula: (alunoEncontrado as { matricula: string; nome: string }).matricula,
        nomeReal: (alunoEncontrado as { matricula: string; nome: string }).nome
      });
    }

    return NextResponse.json(
      { status: "erro", mensagem: "Nenhum aluno encontrado com estes dados." },
      { status: 404 }
    );
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error("[Recuperar Matricula API Error]:", err.message);
    return NextResponse.json(
      { status: "erro", mensagem: "Erro interno ao buscar matrícula." },
      { status: 500 }
    );
  }
}

