"use client";

import Link from "next/link";
import { useEffect } from "react";
import { FunnelBars, RankBars, SplitBar } from "@/components/admin/charts";
import { PanelSection } from "@/components/admin/panel";
import { formats, PeriodSwitch, TrendCard, usePeriodData } from "@/components/admin/trends";
import { AdminPage, Card, ErrorState } from "@/components/admin/ui";
import { Loading } from "@/components/shared/page-state";
import type { AnalyticsView, Ranked } from "@/lib/admin/analytics";
import { formatCount } from "@/lib/admin/format";

// Panel step 4: who comes to the platform and from where, how far they go, what the business
// brought in and the visits of the client sites, by day, week or month.

type Answer = AnalyticsView & { siteVisitsState: "ok" | "not_configured" | "unreadable" };

const span = { dia: "nos últimos 30 dias", semana: "nas últimas 12 semanas", mes: "em 12 meses" };
const longDay = (day: string) => day.split("-").reverse().join("/");
const reais = (cents: number) => formats.brl(cents / 100);
const real = <T,>(values: T[]) => ({ values, quality: "real" as const });

const people = (items: Ranked[]) =>
  items.map((item) => ({
    key: item.label,
    label: item.label,
    value: item.visitors,
    note: `${formatCount(item.views)} ${item.views === 1 ? "abertura" : "aberturas"}`,
  }));

export default function AnalyticsPage() {
  const { period, data, error, load, choose } = usePeriodData<Answer>("/api/admin/analytics");

  useEffect(() => {
    document.title = "Análises · BrotaSites";
  }, []);

  return (
    <AdminPage
      title="Análises"
      description={`Quem visita, até onde vai e o que o negócio trouxe, ${span[period]}.`}
      actions={<PeriodSwitch period={period} onChange={choose} />}
    >
      {error ? (
        <ErrorState title="Não foi possível abrir as análises." text={error} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <div className="grid gap-10">
          <Platform data={data} />
          <Funnel data={data} />
          <Business data={data} />
          <ClientSites data={data} />
        </div>
      )}
    </AdminPage>
  );
}

function Platform({ data }: { data: Answer }) {
  const [first, second] = data.devices;
  const none = "Nenhuma visita contada no período.";
  return (
    <PanelSection id="plataforma" title="Visitas à plataforma">
      <p className="text-[0.9375rem] text-ink-soft">
        {data.visitsSince
          ? `Contadas desde ${longDay(data.visitsSince)}. Antes disso não há registro.`
          : "Nenhuma visita contada ainda. A contagem começa na primeira página aberta."}{" "}
        Sem cookies e sem guardar IP. Robôs e a equipe ficam fora.
      </p>
      {data.visitsSince && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <TrendCard
            id="visitantes"
            title="Visitantes"
            shape="line"
            series={real(data.visitors)}
            format={formats.count}
            data={data}
            note="Cada pessoa conta uma vez por dia. Quem volta em outro dia conta de novo."
          />
          <TrendCard
            id="paginas-abertas"
            title="Páginas abertas"
            shape="line"
            series={real(data.views)}
            format={formats.count}
            data={data}
          />
          <Card>
            <RankBars
              label="Páginas mais visitadas"
              items={people(data.pages)}
              share={false}
              format={formatCount}
              empty={none}
            />
          </Card>
          <div className="grid gap-6">
            <Card>
              <RankBars
                label="De onde vieram"
                items={data.sources.map((item) => ({
                  key: item.label,
                  label: item.label,
                  value: item.visitors,
                }))}
                format={formatCount}
                empty={none}
              />
            </Card>
            {data.campaigns.length > 0 && (
              <Card>
                <RankBars
                  label="Campanhas (utm_campaign)"
                  items={data.campaigns.map((item) => ({
                    key: item.label,
                    label: item.label,
                    value: item.visitors,
                  }))}
                  format={formatCount}
                  empty={none}
                />
              </Card>
            )}
            {first && (
              <Card>
                {second ? (
                  <SplitBar
                    label="Celular e computador"
                    parts={[
                      { label: first.label, value: first.visitors, note: "visitantes" },
                      { label: second.label, value: second.visitors, note: "visitantes" },
                    ]}
                    format={formatCount}
                  />
                ) : (
                  <p className="text-[0.9375rem]">
                    <strong className="font-semibold">{first.label}</strong>: todas as{" "}
                    {formatCount(first.visitors)} visitas do período.
                  </p>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </PanelSection>
  );
}

function Funnel({ data }: { data: Answer }) {
  const empty = data.funnel.every((step) => step.value === 0);
  return (
    <PanelSection id="funil" title="Do primeiro acesso ao site no ar">
      {empty ? (
        <p className="text-[0.9375rem] text-ink-soft">Ninguém começou no período.</p>
      ) : (
        <Card className="grid gap-4">
          <FunnelBars label="Etapas do funil" steps={data.funnel} />
          <p className="text-[0.8125rem] text-ink-soft">
            {!data.visitsInFunnel &&
              "As visitas entram aqui quando o período inteiro tiver sido contado. "}
            Do formulário em diante, são os sites começados no período e até onde cada um chegou. Um
            rascunho apagado conta só como começado.
          </p>
        </Card>
      )}
    </PanelSection>
  );
}

function Business({ data }: { data: Answer }) {
  const listed = (items: Array<{ label: string; count: number }>) =>
    items.map((item) => ({ key: item.label, label: item.label, value: item.count }));
  return (
    <PanelSection id="negocio" title="Negócio">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TrendCard
          id="contas"
          title="Contas novas"
          shape="line"
          series={real(data.accounts)}
          format={formats.count}
          data={data}
        />
        <TrendCard
          id="sites"
          title="Sites começados"
          shape="line"
          series={real(data.sites)}
          format={formats.count}
          data={data}
        />
        <Card>
          <RankBars
            label="Sites por categoria"
            items={listed(data.categories)}
            format={formatCount}
            empty="Nenhum site com categoria no período."
          />
        </Card>
        <Card>
          <RankBars
            label="Sites por cidade"
            items={listed(data.cities)}
            format={formatCount}
            empty="Nenhum site com cidade no período."
          />
        </Card>
        <Card>
          <RankBars
            label="Receita por plano"
            items={data.plans.map((item) => ({
              key: item.plan,
              label: item.plan,
              value: item.cents,
              note: `${formatCount(item.count)} ${item.count === 1 ? "venda" : "vendas"}`,
            }))}
            format={reais}
            empty="Nenhuma venda real no período."
          />
        </Card>
        <Card className="grid content-start gap-2">
          <h3 className="font-sans text-[0.9375rem] font-semibold">Renovações</h3>
          {data.renewals.count === 0 ? (
            <p className="text-[0.9375rem] text-ink-soft">Nenhuma no período.</p>
          ) : (
            <p className="text-[0.9375rem]">
              <strong className="text-[1.5rem] font-semibold tabular-nums">
                {formatCount(data.renewals.count)}
              </strong>{" "}
              · {reais(data.renewals.cents)}
            </p>
          )}
          <p className="text-[0.8125rem] text-ink-soft">
            Só pagamentos reais, sem os reembolsados. O lucro está em{" "}
            <Link
              href="/admin/receita"
              className="touch-target font-semibold text-leaf-deep underline underline-offset-4"
            >
              Receita e lucro
            </Link>
            .
          </p>
        </Card>
      </div>
    </PanelSection>
  );
}

function ClientSites({ data }: { data: Answer }) {
  return (
    <PanelSection id="sites-dos-clientes" title="Visitas aos sites dos clientes">
      <p className="text-[0.9375rem] text-ink-soft">
        {data.siteVisitsSince
          ? `Contadas no servidor desde ${longDay(data.siteVisitsSince)}, sem nada na página do cliente.`
          : "Nenhuma visita contada ainda. A contagem é feita no servidor, sem nada na página do cliente."}{" "}
        Robôs ficam fora, e também quem abre o site pelo painel.
      </p>
      {data.siteVisitsState !== "ok" && (
        <p role="status" className="text-[0.9375rem]">
          {data.siteVisitsState === "not_configured"
            ? "Falta o acesso de leitura à Cloudflare (CLOUDFLARE_ANALYTICS_API_TOKEN) para atualizar estes números."
            : "Não deu para ler a Cloudflare agora. Os números são os da última leitura."}
        </p>
      )}
      {data.siteVisitsSince && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <TrendCard
            id="visitas-sites"
            title="Visitas, todos os sites"
            shape="line"
            series={real(data.siteVisits)}
            format={formats.count}
            data={data}
            note="Uma visita é uma entrada no site vinda de fora dele."
          />
          <Card>
            <RankBars
              label="Sites mais visitados"
              items={data.topSites.map((site) => ({
                key: site.siteId,
                label: site.name,
                value: site.visits,
                note: `${formatCount(site.views)} páginas`,
                href: `/admin/sites/${site.siteId}`,
              }))}
              format={formatCount}
              empty="Nenhuma visita no período."
            />
          </Card>
        </div>
      )}
    </PanelSection>
  );
}
