# Gestor de Banca v2.0.0

Publicar: envie TODOS os arquivos desta pasta (exceto `dev/`, opcional) para o repositório do GitHub Pages.

- `index.html`, `app.js`, `calc.js`, `style.css`, `vendor/` — o aplicativo
- `manifest.json`, `icon-192.png`, `service-worker.js` — PWA
- `dev/` — código-fonte (`app.jsx`) e testes. Para recompilar: `npx babel --config-file dev/babelrc.json dev/app.jsx -o app.js`. Testes de cálculo: `node dev/tests/test-calc.js`

## Dados / Firebase
- Mesmo projeto Firebase (`gestor-de-banca-412d7`), mesmo login (e-mail/senha), mesmo documento `dados/{uid}`.
- O app novo grava SOMENTE no campo novo `gestorV2`. Os campos antigos (ciclos, operações, jogos…) não são lidos nem alterados.
- Sincronização por item (lançamento/saque/objetivo) com data de alteração: dois aparelhos nunca se sobrescrevem às cegas.
- Dinheiro em centavos inteiros (sem erro de arredondamento). Dólar/Reais: só muda a exibição/digitação; tudo é guardado em reais.

## Regras
- Meta diária = (objetivo − resultado acumulado desde o início da meta) ÷ dias restantes. Dia sem lançamento passado também conta no prazo.
- Saque e depósito NUNCA entram no resultado operacional nem na meta.
- Banca atual = banca inicial + resultados − saques + depósitos.
- Semana = segunda a domingo.
