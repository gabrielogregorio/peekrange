# Peekrange - regras do projeto

- Stack: Vite + React 18 + TypeScript + three.js puro (sem react-three-fiber: o loop do jogo fica fora do React).
- Porta fixa 8921. Subir com `./iniciar.sh`.
- React só desenha menu e HUD; o HUD recebe stats a cada 100 ms, nunca por frame.
- Nada de pós-processamento ou blur. FPS máximo é requisito.
- Bonecos têm todos a mesma altura (1,80 m); variedade vem da altura da plataforma.
- Efeitos sintetizados em `audio.ts` com gravações CC0 em `public/sons/`; música CC0 em `public/musica/`. Nunca som de sino alto e agudo (HS, kill, combo): grave e abafado.
- Yaw de jogo só entra na tabela de `sens.ts` com fonte; sem fonte, a pessoa cadastra em "Adicionar qualquer jogo". Presets padrão são neutros, nunca de alguém.
- Todo arquivo de `public/` é carregado com `import.meta.env.BASE_URL` (o site roda em subpasta no GitHub Pages).
- Estilo: linha em branco antes de `return`, `if` sempre com chaves, `+= 1` em vez de `++`.
- Caminho do mouse sem nenhuma suavização: não adicionar lerp/sway/filtro na câmera nem no evento.
- Números de movimento ficam só em `MOVE` (`player.ts`); são aproximados (Riot não publica).
- Antes de entregar: `npm test` e `npm run build` (o build checa os tipos). A CI roda os dois.
