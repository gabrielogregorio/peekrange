<div align="center">

# Peekrange

**[▶ Jogar agora](https://gabrielogregorio.github.io/peekrange/)**

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-20232A?logo=react)
![three.js](https://img.shields.io/badge/three.js-000000?logo=threedotjs)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-green)

</div>

Treino de mira FPS que roda no navegador: alvos de 5 a 100 m, combate contra bots de 11 níveis e conversor de sensibilidade que aceita qualquer jogo. Sem conta e sem servidor: as configurações ficam no seu navegador.

[![Menu, modos Estáticos, Espalhados, Contra o tempo e Combate](docs/demo.gif)](https://gabrielogregorio.github.io/peekrange/)

## Modos

| Modo | Como funciona |
|---|---|
| **Estáticos** | Bonecos parados, do mais perto ao mais longe. Voltam no mesmo lugar. |
| **Espalhados** | Pontos aleatórios do cenário, em alturas diferentes. Cada kill reaparece em outro lugar. |
| **Contra o tempo** | 30 segundos, máximo de kills. O relógio começa no primeiro tiro e o recorde fica salvo. |
| **Combate** | Você contra 1 a 10 bots armados, em rodadas ou mata-mata. O desafio é sair vivo. |

Nos três modos de alvo dá pra ligar movimento livre, bonecos andando e bala infinita.

### Combate

Os bots usam a mesma física que você: correr atirando abre a bala deles também. Eles ouvem passo correndo a cerca de 26 m e tiro a 70 m. Andar com `Shift` ou agachado é silencioso.

| Nível | Reação (ms) | Nível | Reação (ms) |
|---|---|---|---|
| Ferro | 430-620 | Ascendente | 230-295 |
| Bronze | 385-540 | Imortal | 210-270 |
| Prata | 340-460 | Radiante | 195-250 |
| Ouro | 310-410 | Pro player | 165-210 |
| Platina | 280-360 | Xiter | 40-80 |
| Diamante | 250-320 | | |

Além da reação, cada nível muda erro de mira, chance de cabeça, rajada, controle de recuo e movimentação. O Xiter também enxerga através da parede. Os números são estimativas ajustáveis em `src/game/ranks.ts`, não medições oficiais de jogo nenhum.

Mapas: **Ocre** (vila de pedra), **Doca** (contêineres) e **Arena** (aberto, bom pra 1 contra 1).

## Controles

| Tecla | Ação |
|---|---|
| Mouse / clique esquerdo | mira / atira |
| `W` `A` `S` `D` | anda |
| `Shift` | caminha sem barulho |
| `Ctrl` ou `C` | agacha |
| `Espaço` | pula |
| `R` | recarrega |
| `1` / `2` / `Q` | AK / pistola / alterna |
| `N` | próxima música |
| `T` | teste de 360° |
| `Esc` | pausa e abre o menu |

## Sua sensibilidade, de qualquer jogo

Na aba **Sensibilidade**:

- **O jogo está na lista:** escolha, digite sua sens e seu DPI e salve como preset.
- **Não está:** em **Adicionar qualquer jogo**, informe a sens e o DPI que você usa nele, mais os cm que o mouse anda pra girar 360° (ou o yaw, se souber). Ele entra na lista e o preset já fica ativo.

O treino passa a girar com os mesmos cm por 360° do seu jogo. O teste `T` confere isso.

```
sens_destino = sens_origem × yaw_origem × dpi_origem / (yaw_destino × dpi_destino)
cm/360       = 360 / (sens × yaw × dpi) × 2,54
```

Yaw é quantos graus a câmera gira por contagem do mouse com sens 1. Os da lista ficam em `src/game/sens.ts`.

## Personalização

Mira, FOV, 7 skins de arma, cor da cabeça dos bonecos, 5 músicas de fundo, volumes, sombras e escala de renderização.

## Rodar no seu PC

Precisa de Node 22.

```bash
npm ci
npm run dev   # http://127.0.0.1:8921
```

No Linux, `./iniciar.sh` faz o mesmo e `./iniciar.sh --sem-limite` abre o Chrome sem a trava de FPS do monitor.

| Script | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run check` | checagem de tipos |
| `npm test` | testes |
| `npm run build` | checa os tipos e gera `dist/` |
| `npm run preview` | serve o `dist/` |

Os testes cobrem conversão de sensibilidade, níveis dos bots, configurações salvas, músicas e a navegação nos 3 mapas.

## Publicar no GitHub Pages

O workflow `.github/workflows/ci.yml` testa e gera o build em todo push e pull request. Na branch padrão (`main` ou `master`), também publica.

1. Crie o repositório no GitHub.
2. Em **Settings > Pages > Source**, escolha **GitHub Actions**. Só precisa uma vez.
3. Envie o código. O endereço aparece no job `deploy`, no formato `https://<usuario>.github.io/<repositorio>/`.

O build usa caminhos relativos, então funciona com qualquer nome de repositório. Se o primeiro push foi antes do passo 2, rode o workflow de novo em **Actions > CI > Run workflow**.

## Mouse e FPS

- Nenhuma suavização no caminho do mouse: o giro é aplicado no evento e o tiro sai no próprio clique.
- Usa raw input quando o navegador aceita. Se não aceitar, o menu avisa: desligue a aceleração do mouse no sistema.
- Sem blur nem pós-processamento.
- Feito pra computador com mouse e teclado. O Chrome é o navegador em que foi testado.

## Estrutura

```
src/game/engine.ts     loop, mouse, tiro, modos e estatísticas
src/game/combat.ts     percepção, mira e navegação dos bots
src/game/ranks.ts      perfil de cada nível
src/game/arena.ts      mapas do Combate e busca de caminho
src/game/world.ts      estande de tiro
src/game/player.ts     física do movimento
src/game/weapons.ts    cadência, dano por zona e recuo
src/game/sens.ts       conversão de sensibilidade
src/game/settings.ts   configurações e presets (localStorage)
src/game/audio.ts      efeitos sonoros
src/game/music.ts      música de fundo
src/ui/                menu, HUD, mira e conversor (React)
tests/                 testes com o runner do Node
```

## Créditos

Código, mapas, skins e modelos são originais. Gravações e músicas são CC0, com autor e origem em [`public/sons/CREDITOS.md`](public/sons/CREDITOS.md) e [`public/musica/CREDITOS.md`](public/musica/CREDITOS.md).

Projeto independente, sem ligação com os jogos citados no conversor. Os nomes pertencem aos seus donos.

## Licença

[MIT](LICENSE). Os sons e as músicas seguem CC0, como nos créditos acima.
