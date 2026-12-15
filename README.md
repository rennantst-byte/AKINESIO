# Kinesio Therapy: site, painel e área do aluno

Site da Kinesio Therapy (aplicação de bandagem para atletas, loja, eventos e curso) e painel do proprietário em `/admin`.

- **Site:** `index.html`, sem build. Lê produtos, eventos e informações do Supabase.
- **Painel:** `admin/index.html`, com login. Cadastra e edita produtos (com foto e cores), eventos e informações (WhatsApp, Instagram, preços do curso).
- **Área do aluno:** `aluno/index.html`. Aulas em vídeo, progresso, atividade final e certificado.
- **Certificado:** `certificado/index.html?c=CODIGO`. Mostra, imprime em PDF e valida o certificado.
- **Banco:** Supabase, projeto "Kinesio Therapy" (organização ARKINESIO).

## Publicar no Cloudflare

O site fica na pasta `public/` e é publicado como Worker com arquivos estáticos (`wrangler.jsonc`).

1. Cloudflare: **Workers & Pages › Create › Import a repository**, escolha este repositório.
2. Build command: vazio. Deploy command: `npx wrangler deploy`. Root directory: `/`.
3. No GitHub, o app **Cloudflare Workers and Pages** precisa ter acesso a este repositório
   (GitHub › Settings › Applications › Cloudflare Workers and Pages › Configure › Repository access).
4. Cada envio para a branch `main` publica sozinho.

## Configurar o login (uma vez, no painel do Supabase)

1. **Authentication › Sign In / Providers**: desligue **Allow new users to sign up**.
2. **Authentication › URL Configuration**:
   - **Site URL**: o endereço do site, por exemplo `https://akinesio.pages.dev` (ou o domínio próprio).
   - **Redirect URLs**: adicione `https://SEU-ENDERECO/admin/`.
3. **Authentication › Users › Add user › Send invitation**: e-mail do proprietário.
4. Depois que ele aceitar o convite, libere o acesso ao painel rodando no **SQL Editor**:

```sql
insert into public.admins (user_id, email)
select id, email from auth.users where email = 'EMAIL-DO-PROPRIETARIO';
```

Para tirar o acesso de alguém: `delete from public.admins where email = '...';`

## Segurança

- A chave em `assets/js/config.js` é a chave pública do Supabase: ela só permite o que as regras do banco liberam.
- Visitantes só leem produtos ativos, eventos ativos e as informações gerais.
- Só usuários listados em `public.admins` podem criar, editar ou excluir, e enviar fotos.
- Nunca coloque a chave `service_role` neste repositório.

## Treinamento

- No painel: **Cursos** (módulos, aulas, vídeos e atividade final), **Alunos** (matrícula com senha provisória) e **Correções**.
- Vídeos enviados ficam no bucket privado `aulas` (até 50 MB por arquivo no plano gratuito, 1 GB no total). O aluno assiste por link temporário.
- Também aceita link do YouTube (não listado) por aula.
- A matrícula usa a Edge Function `alunos`, que cria a conta do aluno sem enviar e-mail.
- A nota das questões de múltipla escolha é calculada no banco; as escritas são corrigidas no painel. Com nota maior ou igual à mínima do curso, o certificado é emitido automaticamente.
- Área do aluno: início com "continuar assistindo", anéis de progresso, conquistas com comemoração, abas Sobre/Materiais/Dúvidas, próxima aula automática e mural de avisos.
- PDFs de apoio ficam no bucket privado `materiais` (até 10 MB). Dúvidas e avisos ficam nas tabelas `duvidas` e `avisos`; o painel tem a aba Dúvidas e o mural fica em Cursos › Aulas e atividade.
