# Palimpsest

**Pintura sonora e memória — Jéssica Peixoto**

Palimpsest é uma obra interativa de arte generativa sobre a inscrição, transformação, persistência e esquecimento. A pintura conserva os vestígios da sua história: o som modifica a matéria que já está na tela, enquanto o silêncio permite a erosão e a memória pode recuperar pigmento anteriormente inscrito.

## [ABRIR A APLICAÇÃO](https://byjesspt.github.io/palimpsest/)

[Descarregar a aplicação — Palimpsest.zip](https://github.com/byjesspt/palimpsest/raw/refs/heads/main/downloads/Palimpsest.zip)

A aplicação é inteiramente executada no navegador. Não necessita de servidor de aplicação, API, conta ou instalação de dependências.

### Através do GitHub Pages

No repositório, em **Settings → Pages**, escolhe **Deploy from a branch**, a branch principal e a pasta **/ (root)**. O GitHub disponibiliza um endereço HTTPS para abrir e partilhar a obra. As permissões de microfone são concedidas no próprio navegador.

### Em instalação local

Descarrega e extrai o ZIP acima. Com Python 3, na pasta extraída:

```bash
python3 -m http.server 8000
```

Abre `http://localhost:8000`. A ligação local ou HTTPS é importante para a captura do microfone e a instalação da app. Abrir diretamente index.html pode limitar essas funções.

### Instalar no telemóvel ou computador

No Chrome/Edge, abre o endereço HTTPS da aplicação e escolhe **Instalar aplicação** ou **Adicionar ao ecrã principal** no menu do navegador, se disponível. No Safari do iPhone, usa **Partilhar → Adicionar ao ecrã principal**. Após o primeiro carregamento online bem-sucedido e a ativação do service worker, os recursos da obra podem ser usados offline.

## Utilização

- **Autónomo:** demonstração silenciosa, com uma sequência de estímulos simulados.
- **Microfone:** a pintura responde à intensidade, espectro e ataques percussivos do som captado.
- **Ficheiro:** analisa áudio selecionado localmente; o ficheiro não é enviado para um servidor.
- **Erodir / Recordar:** trabalha com estratos efetivamente inscritos na pintura. A vista Vestígios e as miniaturas permitem selecionar uma memória.
- **Atelier:** configura a retenção, transformação, densidade, resposta sonora, pigmento vermelho e matéria.
- **Projeção:** apresenta somente a tela; Exportar imagem e Gravar evolução guardam o resultado visual (a gravação não inclui som).
- **Tela em branco:** inicia uma nova superfície e limpa a memória da sessão. As memórias existem durante a sessão; exporta a obra antes de reiniciar ou fechar.

O microfone e os ficheiros áudio são processados localmente através da Web Audio API. Não existem serviços de terceiros, telemetria, uploads ou áudio gerado pela aplicação.

## Estrutura

- `index.html` — interface.
- `style.css` — identidade visual e layout responsivo.
- `app.js` — análise sonora, pintura, memória e exportação.
- `sonic-matter.js` — deformação contínua do pigmento, com WebGL e alternativa Canvas 2D.
- `manifest.webmanifest`, `pwa.js`, `sw.js`, `icons/` — instalação e cache offline.
- `tests/audio.test.cjs` — testes da análise de sinal e da resposta material.

## Testes

Requer Node.js, sem dependências adicionais:

```bash
node --check app.js
node --check sonic-matter.js
node --check pwa.js
node --check sw.js
node --test tests/audio.test.cjs
```

Os testes usam sinais sintéticos numéricos; a resposta artística em performance, as permissões e o microfone devem ser validados no equipamento real.

© Jéssica Peixoto, 2026. Todos os direitos reservados. A disponibilização pública do código não constitui uma autorização de reutilização ou redistribuição.
