# Acesso Google — Agenda FMP / Firebase Spark

A integração atual usa Firebase Authentication (Google) e Firestore Standard no projeto `aqueous-aileron-517113-t2`. Não exige Cloudflare, Cloud Run, Cloud Functions, cartão ou ativação do plano Blaze.

## Configuração na conta institucional

- Conta responsável: `ti@fmpsc.edu.br`.
- Plano confirmado no console: Spark, sem custos.
- App web: Agenda FMP, ID `1:551012962350:web:0fc66200b9ee69a7e28fbf`.
- Google ativado em Authentication.
- Domínio autorizado: `ti-fmpsc.github.io`.
- Firestore `(default)`, região `southamerica-east1` (São Paulo).
- Regras versionadas em `integrations/google-auth/firestore.rules`; publicar no banco antes de substituir o index de produção.

A configuração pública do Firebase no index identifica o projeto; ela não é uma senha de administrador. Não coloque senhas ou tokens GitHub no Firebase nem no código.

## Fluxo de entrada

1. Acesse a Agenda oficial e clique em **Entrar com Google**.
2. Use uma conta Google verificada com e-mail exatamente `@fmpsc.edu.br`. Subdomínios de alunos e contas pessoais não são aceitos nesta versão.
3. No primeiro acesso é criado um documento `accessRequests/{uid}` com status `pending`. Ainda não existe sessão administrativa da Agenda.
4. Após a aprovação, a pessoa clica novamente em Entrar com Google.
5. A sessão da Agenda dura quatro horas. O SDK Firebase guarda a identidade apenas na sessão deste navegador. Ao recarregar, o index consulta a aprovação no servidor antes de abrir a administração; revogações são verificadas a cada minuto e ao retornar à aba.
6. Falha ao verificar aprovação impede a sessão e exibe uma mensagem para tentar novamente.

## Aprovação

- Entre com o login local `leandropickler` ou `root` e vá a **Configurações → Acesso com Google → Consultar solicitações**.
- Confirme a identidade Google administrativa `ti@fmpsc.edu.br` quando solicitado.
- Também é possível entrar diretamente na Agenda com Google usando `ti@fmpsc.edu.br`; essa é a identidade administrativa inicial e não precisa aprovar a si própria.
- Use Aprovar, Recusar ou Revogar em cada pedido.
- As regras do Firestore verificam a identidade Google administrativa no servidor. O login local sozinho não concede permissão para alterar aprovações no Firebase.
- Não existe senha padrão para root. O registro original foi preservado; a senha pode ser definida pelo administrador local em Configurações. Enquanto inativo, root não permite login.

## Regras

- Sem autenticação: nenhuma leitura/gravação.
- Conta externa, e-mail não verificado ou provedor diferente de Google: nenhuma leitura/gravação.
- Usuário institucional: cria somente o próprio pedido, com status obrigatório pendente; consulta somente o próprio documento.
- Somente `ti@fmpsc.edu.br` pode listar solicitações e mudar a decisão.
- Nome, e-mail e data original não podem ser alterados durante a decisão; somente status, autor e data de revisão.
- Exclusões e outras coleções permanecem bloqueadas.
- As aprovações não são gravadas em JSON público e não são confiadas à memória local do navegador.

## Logins locais e dados existentes

Por padrão, o Google fica ativo e é exigido para os demais usuários; os logins com senha `leandropickler` e `root` continuam disponíveis. Os registros antigos não são apagados. A administração pode ajustar a exigência em Configurações. Essa alteração é publicada nas configurações da Agenda usando o token GitHub atual.

Nenhum agendamento, estoque, carro, empréstimo, usuário ou log existente é reescrito por esta atualização do index. O token GitHub continua local ao navegador e é necessário para gravar os dados da Agenda.

## Limite da arquitetura

O Firebase protege a identidade e os documentos de solicitação/aprovação. Os JSONs públicos do GitHub Pages continuam públicos e a gravação da Agenda continua autorizada pelo token GitHub. Portanto, aprovação de login não altera as permissões do token e não transforma o aplicativo estático em um servidor privado. Uma migração das operações administrativas para dados protegidos no servidor é um projeto separado.

## Verificação

- Sintaxe de todos os scripts do index validada.
- Testes de lógica: pendente sem sessão, criação do pedido, domínio pessoal/subdomínio/sufixo falso, e-mail não verificado, provedor incorreto, aprovação, recusa, revogação, recarga, falha de permissão e recuperação local.
- Simulador Firebase com regras propostas: consulta do próprio pedido permitida; leitura de pedido de outro usuário negada; conta pessoal negada; conta de TI pode consultar os pedidos.
- Teste de login Google real e ciclo completo de aprovação ainda deve ser realizado após publicar as regras e o index.
- O antigo `worker.js` é uma implementação anterior de referência; o novo index não o utiliza.

## Fontes

- https://firebase.google.com/docs/auth/web/google-signin
- https://firebase.google.com/docs/firestore/security/get-started
- https://firebase.google.com/docs/firestore/security/rules-fields
- https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
