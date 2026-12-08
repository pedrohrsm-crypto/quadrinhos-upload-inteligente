import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Balao } from "@/components/ui/Balao";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { Cartao } from "@/components/ui/Cartao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Icone, NOMES_DE_ICONE } from "@/components/ui/Icone";
import { rotaAtiva } from "@/components/ui/Navegacao";
import { Selo } from "@/components/ui/Selo";
import { Tabela } from "@/components/ui/Tabela";
import { SCRIPT_DO_TEMA } from "@/components/ui/AlternarTema";

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("primitivos de interface", () => {
  test("Selo: ícone + palavra para cada tipo (cor nunca é a única indicação)", () => {
    expect(html(h(Selo, { tipo: "ok" }))).toMatch(/<svg[^>]*aria-hidden="true"[\s\S]*>OK</);
    expect(html(h(Selo, { tipo: "erro" }, "bloqueia: página 003 duplicada"))).toMatch(/ERRO[\s\S]*bloqueia: página 003 duplicada/);
    expect(html(h(Selo, { tipo: "alerta" }))).toContain("ALERTA");
  });

  test("Icone: decorativo sem título; com título vira imagem nomeada; todo nome desenha algo", () => {
    expect(html(h(Icone, { nome: "pasta" }))).toContain('aria-hidden="true"');
    const comTitulo = html(h(Icone, { nome: "ok", titulo: "Lote ok" }));
    expect(comTitulo).toContain('role="img"');
    expect(comTitulo).toContain('aria-label="Lote ok"');
    for (const nome of NOMES_DE_ICONE) expect(html(h(Icone, { nome })), nome).toMatch(/<(path|circle)/);
  });

  test("Botao: type=button por padrão; link quando recebe href; submit só se pedido", () => {
    expect(html(h(Botao, null, "Publicar"))).toContain('type="button"');
    expect(html(h(Botao, { type: "submit" }, "Publicar"))).toContain('type="submit"');
    const link = html(h(Botao, { href: "/autor" }, "Ir"));
    expect(link).toContain('href="/autor"');
    expect(link).not.toContain("<button");
  });

  test("Campo: rótulo ligado ao campo; erro liga aria-invalid, aria-describedby e traz o texto com ícone", () => {
    const sem = html(h(Campo, { rotulo: "Título", name: "titulo", id: "t" }));
    expect(sem).toContain('<label for="t"');
    expect(sem).not.toContain("aria-invalid");
    const com = html(h(Campo, { rotulo: "Justificativa", multilinha: true, name: "j", id: "j", erro: "Mínimo de 10 caracteres." }));
    expect(com).toContain("<textarea");
    expect(com).toContain('aria-invalid="true"');
    expect(com).toContain('aria-describedby="j-erro"');
    expect(com).toMatch(/id="j-erro"[\s\S]*ERRO[\s\S]*Mínimo de 10 caracteres\./);
  });

  test("Campo: `alerta` faz do próprio erro visível o role=alert; sem a prop (ou sem erro) não há alerta", () => {
    const base = { rotulo: "Justificativa", multilinha: true, name: "j", id: "j" } as const;
    const comAlerta = html(h(Campo, { ...base, erro: "Mínimo de 10 caracteres.", alerta: true }));
    expect(comAlerta).toMatch(/<p id="j-erro"[^>]*role="alert"[^>]*>[\s\S]*ERRO[\s\S]*Mínimo de 10 caracteres\./);
    expect(html(h(Campo, { ...base, erro: "Mínimo de 10 caracteres." }))).not.toContain("role=");
    expect(html(h(Campo, { ...base, alerta: true }))).not.toContain("role=");
  });

  test("Balao: role note por padrão e alert quando pedido", () => {
    expect(html(h(Balao, { children: "Dica" }))).toContain('role="note"');
    expect(html(h(Balao, { role: "alert", titulo: "Erro", children: "Corrija" }))).toMatch(/role="alert"[\s\S]*Erro[\s\S]*Corrija/);
  });

  test("Balao: role none para dica fixa (não disputa o papel note com a faixa da demonstração)", () => {
    expect(html(h(Balao, { role: "none", children: "Dica" }))).toContain('role="none"');
  });

  test("Etiqueta: link ativo tem aria-current=page; inativo não tem", () => {
    expect(html(h(Etiqueta, { href: "/autor", ativa: true, children: "Autor" }))).toContain('aria-current="page"');
    expect(html(h(Etiqueta, { href: "/ler", children: "Leitor" }))).not.toContain("aria-current");
    expect(html(h(Etiqueta, { children: "PT" }))).toContain("<span");
  });

  test("Cartao: elemento escolhido e sombra de destaque", () => {
    expect(html(h(Cartao, { as: "section", children: "x" }))).toMatch(/^<section/);
    expect(html(h(Cartao, { destaque: true, children: "x" }))).toContain("destaque");
  });

  test("Tabela: legenda obrigatória vira caption e nome da região rolável (focável)", () => {
    const t = html(h(Tabela, { legenda: "Obras do autor", children: h("tbody", null, h("tr", null, h("td", null, "x"))) }));
    expect(t).toContain("<caption");
    expect(t).toContain('aria-label="Obras do autor"');
    expect(t).toContain('tabindex="0"');
    expect(html(h(Tabela, { legenda: "L", legendaVisivel: false, children: h("tbody") }))).toContain("so-leitor");
  });

  test("Navegacao: rota ativa na raiz e nas filhas, nunca em prefixo parcial", () => {
    expect(rotaAtiva("/autor", "/autor")).toBe(true);
    expect(rotaAtiva("/autor/episodios/1/enviar", "/autor")).toBe(true);
    expect(rotaAtiva("/ler/3", "/ler")).toBe(true);
    expect(rotaAtiva("/autoria", "/autor")).toBe(false);
    expect(rotaAtiva("/", "/autor")).toBe(false);
  });

  test("script do tema: lê só 'claro' ou 'escuro' do cookie e grava data-theme; sem dado pessoal", () => {
    expect(SCRIPT_DO_TEMA).toContain("tema=(claro|escuro)");
    expect(SCRIPT_DO_TEMA).toContain("data-theme");
    expect(SCRIPT_DO_TEMA.length).toBeLessThan(300);
  });
});
