# Palimpsest

**Pintura sonora e memória — Jéssica Peixoto**

*Arte generativa interativa · Investigação artística · 2026*

**[ABRIR A APLICAÇÃO](https://byjesspt.github.io/palimpsest/)** · [Descarregar Palimpsest (ZIP)](https://github.com/byjesspt/palimpsest/raw/refs/heads/main/downloads/Palimpsest.zip)

![Pintura generativa com pigmento negro e vermelho disperso sobre uma superfície clara](docs/obra.jpg)

## Conceito

**Pode uma imagem esquecer a sua forma sem esquecer que existiu?**

Palimpsest é uma obra interativa que investiga a relação entre som, matéria visual e memória. O título evoca um palimpsesto: uma superfície que, depois de apagada e novamente inscrita, conserva vestígios da sua história.

A obra transpõe esse princípio para a pintura digital. O som não determina apenas o aparecimento de novos traços: intervém sobre o pigmento que já ocupa a tela, deslocando-o, dilatando-o e alterando a sua forma. O silêncio também participa na composição, permitindo que a matéria assente e que certos gestos se desgastem.

A pintura funciona como uma superfície em constante transformação. Cada inscrição condiciona as seguintes; um gesto perdido pode regressar sem recuperar integralmente a sua forma original. O resultado não é uma imagem final predefinida, mas um processo de acumulação, transformação e esquecimento.

## O som como matéria

O motor visual interpreta características do sinal acústico em tempo real. Em vez de representar uma onda sonora ou ilustrar uma música, a obra traduz essas características em comportamentos materiais.

| Característica sonora | Comportamento visual |
| --- | --- |
| **Intensidade** | Altera a energia do movimento e a pressão dos gestos. |
| **Graves** | Expandem e dilatam o pigmento em áreas mais amplas. |
| **Médios** | Arrastam e deformam a tinta através de correntes visuais. |
| **Agudos** | Introduzem pequenas oscilações e irregularidades nos contornos. |
| **Ataques** | Produzem impulsos que deslocam o pigmento existente. |
| **Silêncio** | Permite o assentamento da matéria e pode desencadear erosão. |

A linguagem visual combina a textura do papel, marcas negras, pigmento vermelho e espaço negativo. A tinta é criada procedimentalmente, sem imagens pré-renderizadas utilizadas como matéria da pintura.

## Uma pintura com memória

A memória não é apenas um rasto que desaparece com o tempo. O sistema guarda estratos de pigmento efetivamente inscritos na tela e permite transformá-los individualmente.

- **Inscrição:** novos gestos passam a integrar a história da composição.
- **Erosão:** um estrato perde parte do pigmento, preservando vestígios.
- **Evocação:** a matéria guardada pode regressar de forma incompleta ou transformada, sobre a pintura existente.
- **Esquecimento:** quando um estrato deixa de ser recuperável, pode subsistir apenas pigmento residual na superfície.

A vista **Vestígios** revela os percursos da matéria, tornando visível o que a pintura acumula e perde. As miniaturas permitem escolher um estrato e comparar o seu estado original com a transformação.

![Vista Vestígios da mesma pintura, com percursos dos gestos e um estrato selecionado a vermelho](docs/vestigios.jpg)

*Registos da mesma composição após cerca de 14,5 segundos de evolução autónoma, produzidos pelo motor original com a alternativa Canvas 2D. São exemplos de saída generativa, não elementos gráficos estáticos usados para construir a pintura.*

## Experimentar

1. Abre a [aplicação](https://byjesspt.github.io/palimpsest/) e experimenta o modo **Autónomo**, que simula estímulos sem gerar som.
2. Escolhe **Microfone** para a pintura responder ao ambiente, à voz ou a um instrumento. Permite o acesso ao microfone e ajusta a sensibilidade.
3. Em alternativa, seleciona um **Ficheiro** de áudio para explorar a resposta a material sonoro local.
4. Alterna entre **Obra** e **Vestígios**. Seleciona uma memória e usa **Erodir** ou **Recordar** para observar como a matéria se transforma.
5. Arrasta o dedo ou o cursor sobre a tela para acrescentar um gesto. Usa **Tela em branco** para iniciar uma composição sem gestos iniciais.
6. Abre **Atelier** para ajustar as propriedades da matéria ou **Projeção** para observar apenas a pintura.

### Atelier

É possível intervir no comportamento da obra através de cinco parâmetros:

- **Retenção:** duração durante a qual um gesto pode permanecer recuperável;
- **Transformação:** grau de alteração da matéria evocada;
- **Densidade:** massa, pressão e comportamento do pigmento;
- **Deslocação sonora:** intensidade da deformação da tinta pelo som;
- **Pigmento vermelho:** presença cromática na composição.

Estão disponíveis diferentes tipos de matéria: gesto, impacto, raspagem, aguada, fissura, filamento e seleção automática.

### Registar a obra

- **Exportar imagem:** guarda a composição em PNG.
- **Gravar evolução:** exporta a evolução visual em WebM ou MP4, consoante o suporte do navegador; não inclui áudio.
- **Projeção:** oculta a interface para privilegiar a observação da obra.

A memória existe apenas durante a sessão. Exporta os resultados antes de reiniciar ou fechar a aplicação.

## Contextos de criação e apresentação

Palimpsest foi desenvolvido como uma experiência de investigação artística digital. Entre as possibilidades de desenvolvimento e apresentação encontram-se:

- instalações interativas em que a presença sonora do público transforma a obra;
- performances experimentais com voz, percussão e outros instrumentos;
- projeções de pintura generativa em diálogo com o silêncio e a duração;
- práticas laboratoriais de composição audiovisual e investigação sobre memória.

Estes são contextos possíveis de utilização, não um registo de exposições ou performances já realizadas.

## Instalação e funcionamento

A aplicação é executada inteiramente no navegador, sem conta, servidor de aplicação ou dependências externas.

### Aplicação web

Abre o [endereço do GitHub Pages](https://byjesspt.github.io/palimpsest/) diretamente no navegador. No Chrome ou Edge, utiliza **Instalar aplicação** ou **Adicionar ao ecrã principal**, quando disponível. No iPhone, utiliza o menu **Partilhar → Adicionar ao ecrã principal** do Safari.

Após o primeiro carregamento online bem-sucedido e a ativação do service worker, os recursos da obra podem ser utilizados offline. A instalação e certas funcionalidades dependem do navegador e do dispositivo.

### Execução local

[Descarrega o ZIP](https://github.com/byjesspt/palimpsest/raw/refs/heads/main/downloads/Palimpsest.zip), extrai os ficheiros e, na pasta que contém `index.html`, inicia um servidor estático com Python 3:

```bash
python3 -m http.server 8000
```

Abre `http://localhost:8000`. Utiliza HTTPS ou localhost para permitir o acesso ao microfone e as funcionalidades PWA. Abrir diretamente o ficheiro HTML pode impedir essas funções.

### Estrutura técnica

| Ficheiro | Função |
| --- | --- |
| `index.html` | Interface e entrada da aplicação. |
| `style.css` | Identidade visual e layout responsivo. |
| `app.js` | Análise acústica, pintura procedimental, estratos de memória, interação e exportação. |
| `sonic-matter.js` | Campo de deslocamento do pigmento com WebGL e alternativa Canvas 2D. |
| `manifest.webmanifest`, `pwa.js`, `sw.js`, `icons/` | Instalação PWA e cache offline. |
| `tests/audio.test.cjs` | Testes numéricos de análise do sinal e resposta material. |
| `docs/` | Registos visuais para documentação do projeto. |

**Privacidade:** o microfone e os ficheiros de áudio são analisados localmente através da Web Audio API. A aplicação não envia esses dados para servidores externos, não grava o som captado pelo microfone e não utiliza telemetria.

Para republicar no GitHub Pages, mantém os ficheiros na raiz, incluindo `.nojekyll` e `icons/`, e configura **Settings → Pages → Deploy from a branch → main → / (root)**. Em futuras atualizações, mantém a versão da cache e os recursos do service worker sincronizados.

### Testes

Com Node.js, sem instalação de dependências adicionais:

```bash
node --check app.js
node --check sonic-matter.js
node --check pwa.js
node --check sw.js
node --test tests/audio.test.cjs
```

Os testes utilizam sinais numéricos sintéticos. Não substituem a avaliação artística, a verificação de permissões e os ensaios com microfone e equipamentos reais.

## Sobre a autora

**Jéssica Peixoto** · Percussionista e artista, com formação em criação artística contemporânea.

Palimpsest cruza a experiência musical com a criação visual generativa, tomando o som como agente de transformação e a memória como princípio de composição.

Projeto relacionado: [Rhythmic Geometry — Polirritmia, síntese sonora e geometria generativa](https://github.com/byjesspt/rhythmic-geometry), que investiga as relações entre estrutura rítmica, tempo e forma.

## English summary

**Palimpsest — Sound painting and memory** is an interactive generative artwork by Jéssica Peixoto. It explores inscription, persistence, transformation and forgetting through a continuously evolving digital painting. Live sound and audio files influence the displacement of existing pigment; silence allows erosion, while stored layers can return in altered form. A dedicated trace view makes the history of the painting accessible, allowing participants to erode and recall specific marks.

Developed with JavaScript, the Web Audio API, Canvas 2D and WebGL, the work runs locally in the browser. It can be explored as an interactive digital artwork or as a basis for audiovisual performance and installation.

## Autoria e direitos de utilização

**© 2026 Jéssica Peixoto. Todos os direitos reservados / All rights reserved.**

A obra é disponibilizada publicamente para consulta, experimentação pessoal e documentação do projeto. A publicação do código não constitui uma licença de código aberto nem uma autorização geral de reprodução, adaptação, redistribuição, exploração comercial ou apresentação pública.

Para reutilizar a obra, o código ou os registos visuais, ou para propostas de colaboração e exposição, solicita autorização prévia à autora, sem prejuízo dos direitos garantidos pela legislação aplicável e pelos termos da plataforma.
