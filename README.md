# GG Play PT (Stremio Addon PT-PT) 🇵🇹🎬🧸

> **Addon Stremio de alto desempenho para Filmes, Séries e Animação em Português de Portugal (PT-PT) e Cinema Nacional**, com suporte a streams diretos HTTP/HLS e arquitetura de segurança de nível empresarial.

---

## 📌 Por que os addons antigos deixaram de funcionar?

Os addons referenciados (`anima-o-pt-pt-addon-stremio` e `filme-series-e-novelas-portuguesas`) falharam devido a três causas críticas identificadas na nossa engenharia reversa:

1. **Bloqueio Judicial em Portugal (DNS RPZ / MAPiNET)**:
   - Os domínios upstream originais (`tvparapobreskids.com` e `novelasportuguesas.com`) foram bloqueados judicialmente pelas operadoras portuguesas (MEO, NOS, Vodafone) no IP `13.39.171.53`, retornando **HTTP 451 (Unavailable For Legal Reasons)**.
2. **Timeout Serverless na Vercel (10 segundos)**:
   - Os scrapers antigos executavam loops síncronos de até 500 páginas HTML a cada requisição de catálogo. No plano gratuito da Vercel, as lambdas expiram em 10 segundos, causando `504 Gateway Timeout`.
3. **Perda de Cache por Cold-Starts**:
   - As variáveis globais de cache em memória eram limpas a cada arranque de função na Vercel, forçando novo scraping exaustivo a cada utilizador.

---

## ✨ Como o GG Play PT resolveu tudo isso:

* **Arquitetura de Catálogo Híbrida (0ms de latência)**:
  - **Tier 1 (Seed Imediato)**: Base curada dos maiores clássicos infantis e do cinema português (O Rei Leão, Shrek, Toy Story, Nemo, Carros, Shin Chan, Balas & Bolinhos, Variações, etc.) com resposta instantânea e imune a quedas de upstream.
  - **Tier 2 (Sincronização Dinâmica)**: Cache inteligente com deduplicação de pedidos em tempo real.
* **Streams Rápidos HTTP / HLS em CDN Cloudflare**:
  - Streams diretos de alta velocidade com áudio e dobragem verificada em **Português de Portugal (PT-PT)** em 4K, 1080p e 720p.
* **Segurança Reforçada (Baseada no `stremio-http-addon`)**:
  - **Proteção Anti-SSRF**: Bloqueio total de endereços privados (`127.0.0.1`, `10.0.0.0/8`, `192.168.0.0/16`, AWS/GCP `169.254.169.254`).
  - **Assinatura Criptográfica HMAC-SHA256**: Endpoints de proxy exigem assinatura e expiração temporária, impedindo uso indevido como open-relay.
  - **Sliding-Window Rate Limiting**: Proteção de tráfego por IP contra ataques de botnet e scraping abusivo.
  - **Prevenção de Injeção CRLF**: Sanitização estrita de cabeçalhos e IDs do Stremio.

---

## 🚀 Como Executar Localmente

### 1. Iniciar com 1 Clique (Windows)
Basta dar **duplo clique** no ficheiro:
* **`Iniciar-GG-Play.bat`** (ou `start.bat`)

O script:
- Verifica se o Node.js está instalado.
- Instala as dependências automaticamente se for a primeira vez.
- Inicia o servidor local na porta 7000.
- Abre automaticamente o navegador no Painel de Instalação (`http://127.0.0.1:7000`).

> 💡 **Dica:** Pode executar `Criar-Atalho-Ambiente-Trabalho.bat` para ter um ícone direto no seu Ambiente de Trabalho (Desktop)!

### 2. Iniciar pelo Terminal (Opcional)
```bash
# Instalar dependências
npm install

# Executar testes
npm test

# Iniciar servidor
npm start
```

Após iniciar:
- **Painel Web de Instalação:** `http://127.0.0.1:7000`
- **Manifest URL:** `http://127.0.0.1:7000/manifest.json`
- **Instalar diretamente no Stremio:** `stremio://127.0.0.1:7000/manifest.json`

---

## ⚡ Como Fazer Deploy na Vercel (Gratuito)

O projeto já inclui `vercel.json` e `api/index.js` configurados para a plataforma Vercel:

1. Instale a CLI da Vercel ou utilize o dashboard web:
   ```bash
   npm i -g vercel
   vercel
   ```
2. Após o deploy, o seu addon ficará acessível 24/7 no link fornecido pela Vercel:
   `https://seu-projeto.vercel.app/manifest.json`

---

## 📺 Como Instalar no Stremio (Smart TV, PC, Telemóvel)

1. Abra a aplicação do **Stremio**.
2. Clique no ícone de puzzle 🧩 (**Addons**).
3. Na barra de pesquisa no topo, cole o URL do seu manifest:
   ```
   https://seu-projeto.vercel.app/manifest.json
   ```
4. Clique em **Instalar**!
