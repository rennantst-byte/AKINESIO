# Kinesio Therapy: site e painel

Site da Kinesio Therapy (aplicação de bandagem para atletas, loja, eventos e curso) e painel do proprietário em `/admin`.

- **Site:** `index.html`, sem build. Lê produtos, eventos e informações do Supabase.
- **Painel:** `admin/index.html`, com login. Cadastra e edita produtos (com foto e cores), eventos e informações (WhatsApp, Instagram, preços do curso).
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
