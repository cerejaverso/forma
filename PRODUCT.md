# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

O usuário principal é o dono ou fundador que também faz o marketing da própria marca. Ele entra na Forma para montar uma campanha inteira — estratégia, peças e agenda — sem perder a consistência da marca.

Times internos, agências e freelancers podem aparecer depois; não são o usuário para o qual o fluxo foi confirmado.

## Product Purpose

A Forma é um Campaign Studio: tira a marca do contexto solto (site, redes, pesquisa, perfil) e deixa uma campanha planejada, com peças e criativos alinhados à voz e à oferta.

Sucesso é o fundador sair com a campanha montada — não só com uma imagem solta, nem só com um briefing.

## Positioning

O mecanismo é um fluxo só: presença pública e pesquisa → contexto de marca → plano de campanha (estratégia, pilares, agenda, copy, placements) → criativos no Image Studio.

Não é um gerador de imagem com marca colada depois, nem um painel de anúncios Meta. O Image Studio e o Meta Connect existem para servir o plano de campanha.

## Operating Context

- App web em português do Brasil. Dev local: Vite em `http://localhost:5173`, API Hono em `http://127.0.0.1:8787`.
- Ritual: conta → marca → pesquisa pública → contexto/identidade → estúdio de conteúdo → wizard de campanha → plano persistido → Image Studio / biblioteca.
- Meta Connect, quando ligado, lê a conta (insights, presença) para enriquecer marca e campanha. Publicação ainda não está no corte enviado.
- Docs de produto em `docs/product/` (WAVES, META-CONNECT, DOMAIN). Não substituem este arquivo.

## Capabilities and Constraints

Confirmado neste init:

- Interface e vocabulário só em português do Brasil.
- O trabalho ponta a ponta é montar a campanha (estratégia, peças, agenda) com consistência de marca.
- Destino de produto: a Forma deve publicar no Instagram/Meta. Hoje isso não existe — o corte enviado não publica sozinho, e o Meta Connect v1 é somente leitura (`ads_read`, sem `ads_management` nem publish). Tratar publicação como capacidade a construir, não como fato já enviado.

Já enviado (repositório; não reaberto neste init):

- Cadastro/login, marcas, pesquisa pública com relatório revisável, perfil de marca, biblioteca, briefing e plano de campanha, desdobramento por placement, geração de criativos, Image Studio.
- Pesquisa distingue fato de inferência e aponta fontes consultadas.
- Mercado primário Brasil. Intel competitiva: API oficial Meta + fluxo assistido (colar URL/export); sem scraping.
- Não rotular reach/spend de Ad Library pública como ROAS de concorrente.

Aberto:

- Publicação: um clique com confirmação humana vs. envio desacompanhado; escopo orgânico vs. ads.

## Brand Commitments

- Nome: **Forma — Campaign Studio**.
- Voz da interface: português do Brasil, copy direta, sem jargão de schema/API na cara do usuário.
- Origem: Cerejaverso. Deploy de referência citado no README: `https://forma.cerejaverso.com`.

## Evidence on Hand

- App executável em `apps/web` + `apps/api`; contratos em `packages/contracts`.
- Documentação de produto e deploys em `docs/product/` e `docs/deploy/`.
- Não há depoimento de cliente, case, press ou benchmark externo. Trabalho futuro não deve inventá-los.

## Product Principles

1. A unidade de trabalho é a campanha completa, não o post isolado nem o canvas isolado.
2. Consistência de marca governa pesquisa, copy, agenda e criativo.
3. Português do Brasil é o idioma do produto, não uma camada de tradução.
4. Fato de pesquisa não se mistura com inferência da IA.
5. Publicar no Instagram/Meta é o destino; o corte atual para em planejar e criar — o gap fica visível, não disfarçado.
