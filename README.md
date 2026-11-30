# 🏆 Gincana Cultural Interclasses 2026 — E.M. Lindaura Silva

Placar interativo ao vivo, checklist de tarefas bônus, histórico filtrável e área protegida por senha para os jurados lançarem notas.

## 🔐 Senha de Acesso dos Jurados

- **Senha padrão:** `Lindaura@2026`
- Quem não tiver a senha pode visualizar o **Placar**, **Provas & Regras**, **Detalhes da Turma** e **Histórico** normalmente (somente leitura).
- Apenas quem informar a senha consegue **lançar pontos**, **excluir lançamentos**, **importar backup** ou **resetar a gincana**.
- No Vercel, você pode alterar essa senha a qualquer momento criando a variável de ambiente `ADMIN_PASSWORD`.

## 🗂️ Estrutura do Projeto

```text
├── index.html          # Estrutura principal da aplicação
├── css/
│   └── styles.css      # Estilos, tema claro/escuro, animações e modo telão
├── js/
│   ├── data.js         # Turmas, professores, representantes, categorias e regras
│   ├── sound.js        # Efeitos sonoros via Web Audio API
│   ├── api.js          # Cliente híbrido (Supabase/Vercel ou LocalStorage)
│   └── app.js          # Renderização, ranking animado, filtros e autenticação
├── api/
│   ├── _utils.js       # Helpers de autenticação HMAC e integração REST com Supabase
│   ├── auth.js         # Endpoint /api/auth (login e validação de sessão)
│   └── scores.js       # Endpoint /api/scores (leitura pública e escrita protegida)
├── supabase/
│   └── schema.sql      # Script SQL para criar a tabela no Supabase
├── vercel.json         # Configuração de deploy e headers no Vercel
└── .env.example        # Modelo das variáveis de ambiente
```

## ❓ Precisa criar banco de dados no Supabase?

**Depende de como você vai usar:**

1. **Com Supabase (Recomendado para o dia da gincana):**
   - **Sim, precisa**, se você quiser que os jurados lancem pontos nos celulares deles e o **Placar / Modo Telão** em outro computador (ou no celular dos alunos) atualize automaticamente em tempo real!
   - Sem banco de dados, cada navegador salva apenas no seu próprio `localStorage`.

2. **Sem Supabase (Modo Local):**
   - Se você abrir o site usando apenas um único computador/navegador (por exemplo, o computador ligado ao projetor fazendo tudo), ele funciona automaticamente sem precisar configurar banco algum (`🟡 Modo Local`).

## 🚀 Como subir no Vercel + Supabase (Passo a Passo)

### 1. Criar o banco no Supabase (gratuito)
1. Acesse [supabase.com](https://supabase.com) e crie um novo projeto.
2. No menu lateral, abra **SQL Editor** → **New query**.
3. Copie e cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
4. Vá em **Project Settings** → **API** e copie:
   - `Project URL` (`SUPABASE_URL`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`) — *nunca compartilhe essa chave no frontend; ela fica apenas nas variáveis privadas do Vercel*.

### 2. Publicar no Vercel
1. Acesse [vercel.com](https://vercel.com) e importe este repositório do GitHub (`Gincana_Lindaura_2026`).
2. Em **Environment Variables**, adicione:
   - `ADMIN_PASSWORD` = `Lindaura@2026` *(ou outra senha de sua preferência)*
   - `AUTH_SECRET` = *(qualquer texto longo e aleatório)*
   - `SUPABASE_URL` = *(URL do seu projeto Supabase)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *(chave `service_role` do Supabase)*
3. Clique em **Deploy**.

Pronto! Quando o `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` estiverem configurados, o selo no topo mudará automaticamente para **`🟢 Ao Vivo (Supabase)`** e o placar atualizará a cada 5 segundos em todos os dispositivos.
