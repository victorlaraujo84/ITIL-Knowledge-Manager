# Especificação de Segurança Firestore (Phase 0)

## 1. Invariantes de Dados
1. Nenhum usuário não autenticado ou com e-mail não verificado pode ler, listar ou gravar documentos em qualquer coleção.
2. Todo documento em `/users/{userId}/articles/{articleId}`, `/users/{userId}/articles/{articleId}/messages/{messageId}` e `/users/{userId}/syncLogs/{logId}` pertence exclusivamente ao `userId` correspondente a `request.auth.uid` e `authorUid == request.auth.uid`.
3. Uma mensagem só pode ser criada se o artigo pai existir e pertencer ao mesmo `request.auth.uid`.
4. Campos imutáveis (`id`, `authorUid`, `createdAt`) não podem ser alterados após a criação; `createdAt` e `updatedAt` devem ser obrigatoriamente iguais a `request.time`.
5. Artigos com status `Published` não permitem alteração direta de conteúdo técnico sem transição explícita de revisão para `Draft`.

## 2. Payloads Adversariais ("Dirty Dozen")
1. **Unauthenticated Read/Write**: Acesso sem `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Usuário autenticado com `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Article Read**: Usuário B tentando ler `/users/userA/articles/kb_1` -> `PERMISSION_DENIED`.
4. **Cross-Tenant Article Spoof Create**: Usuário B tentando criar artigo em `/users/userA/articles/kb_2` com `authorUid: userB` -> `PERMISSION_DENIED`.
5. **Identity Spoofing**: Usuário A tentando criar artigo com `authorUid: userB` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: Payload contendo campo extra não permitido `isAdmin: true` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: ID de documento com 200 caracteres ou caracteres inválidos (`../admin`) -> `PERMISSION_DENIED`.
8. **Size Exhaustion (DoW)**: `title` acima de 300 chars ou `audience` com mais de 20 itens -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Criação/atualização enviando `createdAt` ou `updatedAt` diferente de `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Atualização tentando alterar `authorUid` ou `createdAt` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Tentativa de alterar `title` ou `deploymentProcedure` em artigo já `Published` sem ação explícita de reabertura -> `PERMISSION_DENIED`.
12. **Orphan Message Write**: Tentativa de gravar mensagem apontando para `articleId` inexistente -> `PERMISSION_DENIED`.
