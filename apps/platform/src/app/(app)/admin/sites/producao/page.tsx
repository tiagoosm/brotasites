"use client";

import { PipelineList } from "@/components/admin/pipeline-list";

export default function ProductionPage() {
  return (
    <PipelineList
      view="production"
      title="Em produção"
      description="Sites a caminho de ir ao ar: em que etapa estão, há quanto tempo e quanto já custaram de IA. Os parados aparecem primeiro."
      empty={{
        title: "Nenhum site em produção agora.",
        text: "Quando um cliente enviar o formulário, o site aparece aqui até ir ao ar.",
      }}
    />
  );
}
