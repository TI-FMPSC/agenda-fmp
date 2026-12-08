# Acesso institucional Google — Agenda FMP

## O que foi preparado

- Contas Google do Workspace `fmpsc.edu.br` solicitam acesso no primeiro login.
- Solicitações ficam no armazenamento privado do serviço, com status pendente, aprovado, recusado ou revogado.
- Somente os logins locais `leandropickler` e `root`, com confirmação da senha, administram as solicitações.
- O token do GitHub continua exclusivamente no navegador para gravar os dados do sistema.
- Nenhuma senha padrão do root é publicada. O usuário root começa inativo até a definição de senha.
- A mudança para Google só ocorre quando ativada nas Configurações. Até lá, todos os logins anteriores continuam funcionando.

## 1. Cliente Google

Na conta institucional, abra Google Cloud Console → Google Auth Platform. Configure a tela de consentimento como interna à organização, quando essa opção estiver disponível. Em Clients/Credenciais, crie um cliente OAuth do tipo **Aplicativo da Web**.

Origem JavaScript autorizada: `https://ti-fmpsc.github.io`

Não inclua `/agenda-fmp/`, parâmetros ou fragmentos na origem. O fluxo utiliza o botão oficial Google Identity Services com janela de seleção da conta e callback JavaScript; não precisa de Client Secret no index. Guarde o **Client ID** terminado em `.apps.googleusercontent.com`.

Se a administração Workspace bloquear aplicativos OAuth, libere esse cliente para os usuários da instituição. A aprovação da instituição e a aprovação dentro da Agenda são controles diferentes.


## Cliente criado em 08/12/2026

- Projeto Google Cloud: `Agenda FMP - Login Google` (`aqueous-aileron-517113-t2`).
- Público: interno à organização FMP.
- Cliente web: `Agenda FMP - GitHub Pages`.
- Origem confirmada: `https://ti-fmpsc.github.io`.
- Client ID público: `551012962350-v6lkr9c4lm8t419fssj2sget1ub1k0av.apps.googleusercontent.com`.
- Status: cliente OAuth criado; serviço de autenticação ainda não publicado e login Google ainda não ativado na Agenda.

## 2. Serviço de autenticação

O arquivo `integrations/google-auth/worker.js` está preparado para Cloudflare Workers. Ele verifica a assinatura RS256 com as chaves públicas oficiais do Google, emissor, destinatário, validade, nonce, e-mail verificado e domínio Workspace.

1. Crie um Worker e cole o conteúdo do arquivo.
2. Crie um namespace KV e vincule-o ao Worker com o nome **AUTH_STORE**.
3. Configure as variáveis:
   - **GOOGLE_CLIENT_ID**: o Client ID do passo anterior.
   - **ALLOWED_ORIGIN**: `https://ti-fmpsc.github.io`.
4. Publique o Worker e copie seu endereço HTTPS, por exemplo `https://agenda-fmp-auth.sua-conta.workers.dev`.

As decisões e sessões ficam no KV. O Worker não usa nem armazena o token GitHub. Para confirmar administradores locais, consulta os hashes em `dados/usuarios.json` no repositório público `TI-FMPSC/agenda-fmp`. Senhas são transmitidas via HTTPS para validação e não são persistidas pelo serviço. Não habilite logs de corpos de requisição, credenciais ou senhas.

## 3. Ativação no sistema

1. Entre como `leandropickler`.
2. Vá a Configurações → Acesso com Google.
3. Defina a senha exclusiva do root, com pelo menos 12 caracteres. Confirme com a sua senha administrativa atual.
4. Informe o Client ID e o endereço HTTPS do Worker.
5. Marque **Ativar login Google e aprovação obrigatória** e salve. O sistema testa se o serviço está configurado para o mesmo Client ID e domínio antes de ativar.
6. Faça um teste com uma conta institucional diferente em janela anônima: o primeiro login deverá ficar pendente e não abrir a administração.
7. Com Leandro ou root, consulte as solicitações, confirme sua senha e aprove a conta. A pessoa deve entrar com Google novamente para receber uma sessão.
8. Teste uma recusa e uma revogação antes de liberar para todos.

## Comportamento

- Google aprovado: sessão de até quatro horas; revogação conferida a cada minuto e ao recarregar.
- Conta pendente/recusada/revogada: sem sessão administrativa.
- Outros domínios: não podem solicitar acesso.
- Root sem senha configurada: inativo.
- Antes de ativar: logins antigos preservados.
- Depois de ativar: apenas Leandro e root entram com senha. Os registros antigos de usuários não são apagados.
- Para desativar: entre com Leandro/root, desmarque a opção e salve.

## Limite da arquitetura atual

A aprovação protege o fluxo de autenticação implementado, mas não torna privados os JSONs ou o código publicados no GitHub Pages. O aplicativo atual continua sendo um front-end estático e usa um token GitHub no navegador para gravar. Quem possui esse token tem as permissões concedidas a ele no GitHub, independentemente do login da interface. Uma proteção integral dos dados e das operações exigirá mover a leitura/gravação administrativa para um servidor autorizado; essa migração não foi realizada aqui.

## Fontes oficiais

- https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- https://developers.google.com/identity/gsi/web/reference/js-reference