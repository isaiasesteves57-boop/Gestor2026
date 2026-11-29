# Gestão de Banca — projeção original × banca real

App web estático (HTML + CSS + JavaScript, sem backend e sem instalação).

## Arquivos para enviar ao GitHub (mantenha as pastas)
- `index.html` (na raiz)
- `css/style.css`
- `js/core.js` (cálculos) e `js/app.js` (telas)
- `tests/core.test.js` (opcional: `node tests/core.test.js` roda os 9 cenários de teste)

## Publicar no GitHub Pages
1. Crie um repositório e envie os arquivos acima (Add file > Upload files).
2. Em **Settings > Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`, e salve.
3. Aguarde 1 a 2 minutos; o endereço aparece nessa mesma tela.

## Onde ficam os dados
No armazenamento local (localStorage) do navegador, vinculado a este navegador e a este dispositivo. Limpar os dados do site apaga tudo, e outro aparelho não enxerga esses dados. Não há sincronização na nuvem.

## Backup e restauração
- **Fazer backup:** Config. > Dados e backup > *Fazer backup (JSON)* baixa um arquivo `.json`.
- **Restaurar:** Config. > *Restaurar backup* e escolha o `.json` (substitui os dados atuais, com confirmação).
- Também há CSV do espelho e dos saques.
- Faça backup antes de limpar dados do navegador ou trocar de aparelho.

## Regras principais
- Projeção original: juros compostos diários sobre dias corridos; nunca é alterada por saques ou resultados.
- Banca real = banca inicial + resultados lançados − saques.
- Saque = % configurado × lucro positivo real da semana (7 dias corridos a partir do dia 1), só após clicar em EFETUAR SAQUE.
- Moeda: só a exibição muda; valores internos ficam em R$. Câmbio automático (AwesomeAPI) quando houver conexão, ou manual.
