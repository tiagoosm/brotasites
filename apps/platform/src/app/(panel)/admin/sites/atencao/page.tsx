"use client";

import { PipelineList } from "@/components/admin/pipeline-list";

export default function AttentionPage() {
  return (
    <PipelineList
      view="attention"
      title="Precisam de atenção"
      description="Sites com falha ou parados além do limite de cada etapa, do mais grave e mais antigo para o resto."
      empty={{
        title: "Nenhum site parado ou com falha.",
        text: "Tudo andando dentro dos limites de cada etapa.",
      }}
    />
  );
}
