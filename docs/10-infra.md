# Infraestrutura na Oracle · POC de publicação científica

13/12/2026 · Versão 0.1, proposta para revisão do responsável.

Base: TRD §1, §7 e §8, ADR-001, ADR-003 e ADR-009; segurança 1.0 (AM-025, AM-026, AM-030 a AM-033 e as decisões 1 e 4). Limites do plano gratuito conferidos na documentação da Oracle em 13/12/2026.

Os cliques no console e os comandos na VM são seus. Os scripts ficam em `infra/oracle/` e nenhum deles pede ou mostra senha, chave privada ou a chave das cópias.

## 1. Resumo

Duas VMs Arm iguais na região US East (Ashburn, `us-ashburn-1`), a região de origem da conta, homologação primeiro e produção depois. Cada uma roda Caddy, API e PostgreSQL com Docker Compose (`infra/oracle/compose.yml`). O acesso de administração é só pelo OCI Bastion; da internet, só as portas 80 e 443 respondem. Os segredos ficam no OCI Vault, e a VM lê só os do seu ambiente. Na produção, o banco fica num volume em bloco, com cópia noturna criptografada com a sua chave para o Object Storage e cópia semanal do volume.

## 2. Custo

O custo esperado é R$ 0 por mês, porque tudo cabe no plano Always Free. A tabela mostra onde uma escolha diferente no console passa a cobrar.

| Recurso | Cota grátis | O que a POC usa | O que passa a cobrar |
| --- | --- | --- | --- |
| VMs Ampere A1 | 2 OCPU e 12 GB no total | 2 VMs `VM.Standard.A1.Flex` de 1 OCPU e 6 GB | Qualquer outro formato de VM, ou passar de 2 OCPU e 12 GB somando as duas |
| Disco de boot e volumes em bloco | 200 GB somados | cerca de 47 GB por VM + 50 GB de dados na produção ≈ 144 GB | Passar de 200 GB, ou desempenho acima de "Balanced" |
| Cópias de volume | 5 no total | 4 cópias semanais do volume de dados | Usar as políticas prontas Bronze, Silver ou Gold, que guardam mais de 5 |
| Object Storage | 10 GB em conta com pagamento conforme o uso; 50 mil pedidos por mês | Cópias do banco por 30 dias, poucos MB cada | Passar de 10 GB ou de 50 mil pedidos |
| Vault | 150 segredos; chave HSM até 20 versões | 8 segredos e 1 chave | Marcar "virtual private vault" na criação do cofre |
| Bastion, Cloud Shell, rede (VCN, gateways) | grátis | 1 bastion | Nada nesta POC |
| Saída de dados para a internet | 10 TB por mês | muito menos | Passar de 10 TB |
| Notificações por e-mail (alarmes) | 1.000 por mês | poucas | Passar de 1.000 |

Ao passar a conta para pagamento conforme o uso, a Oracle pode fazer uma verificação no cartão. O alerta de orçamento de R$ 1 (passo 1) avisa por e-mail se algo começar a cobrar.

## 3. O que vai existir

| Recurso | Homologação | Produção |
| --- | --- | --- |
| Compartimento | `poc-publicacao` (o mesmo) | |
| Rede | VCN `req-vcn`, sub-rede pública (a mesma) | |
| VM | `req-homolog` | `req-prod` |
| IP público | reservado | reservado |
| Dados do banco | disco de boot, em `/srv/req-dados` | volume em bloco `req-dados-prod` (50 GB) em `/srv/req-dados` |
| Segredos no Vault | `homolog-*` (4) | `prod-*` (4) |
| Grupo dinâmico | `req-homolog` | `req-prod` |
| Cópias | nenhuma (só dados fictícios) | bucket `req-copias-prod` toda noite e volume toda semana |
| Bastion | `req-bastion` (o mesmo) | |

## 4. Mudança em relação ao ADR-009

O ADR-009 diz que a imagem é montada no seu computador e enviada por ssh. Esta proposta monta as imagens na própria VM, a partir do código do GitHub, porque o repositório é público, as imagens base têm versão Arm e assim nada precisa atravessar o Bastion além do comando. O `publicar.sh` só aceita commit que já está no `main` com o CI todo verde. Decidido pelo responsável em 13/12/2026: montar na VM.

## 4a. Mudança de região

O TRD previa São Paulo. A região de origem da conta Oracle é a US East (Ashburn), e as VMs Arm só são grátis na região de origem, então tudo fica lá. Decidido pelo responsável em 13/12/2026. Com isso, os dados pessoais passam a ficar nos Estados Unidos, o que é transferência internacional pela LGPD (art. 33) e precisa estar registrado antes de entrarem dados reais na produção (ver o ponto em aberto na §8). A homologação só tem dados fictícios.

## 5. Passo a passo

Tudo é criado na região US East (Ashburn), que é a de origem da conta: as VMs Arm só são grátis na região de origem. Confira a região no alto do console antes de cada passo. Cada passo diz onde fica no console. Os nomes de menu são os do console em inglês.

### Parte A · Conta (uma vez)

**1. Pagamento conforme o uso e orçamento.** Billing & Cost Management → Upgrade and Manage Payment → Pay As You Go. Depois, Billing & Cost Management → Budgets → Create Budget: alvo a conta inteira (compartimento raiz), valor mensal R$ 1, alerta em 100% do gasto real, com o seu e-mail. Recomendo também ligar o segundo fator no seu login da Oracle, se ainda não estiver.

**2. Compartimento.** Identity & Security → Compartments → Create Compartment: nome `poc-publicacao`, dentro da raiz. Tudo o que vem depois fica nele.

**3. Rede.** Networking → Virtual Cloud Networks → Start VCN Wizard → Create VCN with Internet Connectivity: nome `req-vcn`, compartimento `poc-publicacao`, CIDRs padrão. Depois, na sub-rede pública → Security List → Ingress Rules:
- apague a regra da porta 22 vinda de `0.0.0.0/0` (o ssh vai entrar só pelo Bastion, no passo 8);
- adicione TCP, origem `0.0.0.0/0`, porta de destino 80;
- adicione TCP, origem `0.0.0.0/0`, porta de destino 443.
Deixe as regras de ICMP como estão.

**4. Cofre e chave.** Identity & Security → Vault → Create Vault: nome `req-cofre`, compartimento `poc-publicacao`, **sem** marcar "Make it a virtual private vault" (esse é pago). Dentro do cofre → Master Encryption Keys → Create Key: nome `req-chave`, Protection Mode HSM, AES 256 bits. Anote os OCIDs do compartimento, do cofre e da chave (não são segredos).

**5. Segredos.** Abra o Cloud Shell (ícone `>_` no alto do console) e rode:

```bash
git clone --depth 1 https://github.com/arturLMoretti/poc-publicacao
bash poc-publicacao/infra/oracle/criar-segredos.sh homolog OCID_DO_COMPARTIMENTO OCID_DO_COFRE OCID_DA_CHAVE
```

O script cria `homolog-postgres-senha`, `homolog-dono-senha`, `homolog-api-senha` e `homolog-segredo-auth` com valores aleatórios que ninguém vê. Para a produção, o mesmo comando com `prod`, no passo 15.

### Parte B · Homologação

**6. VM de homologação.** No seu computador, crie um par de chaves ssh só para a POC (com frase de proteção):

```bash
ssh-keygen -t ed25519 -C req-oracle -f ~/.ssh/req-oracle
```

Compute → Instances → Create Instance:
- nome `req-homolog`, compartimento `poc-publicacao`;
- Image: Oracle Linux 9; Shape: Ampere → `VM.Standard.A1.Flex`, 1 OCPU e 6 GB (aparece "Always Free-eligible");
- Networking: `req-vcn`, sub-rede pública, com IPv4 público;
- SSH keys: envie o arquivo `~/.ssh/req-oracle.pub` (a pública, nunca a outra);
- Boot volume: tamanho padrão;
- Advanced options → Management → Cloud-init script: cole o conteúdo de `infra/oracle/cloud-init.yaml`;
- Advanced options → Oracle Cloud Agent: ligue o plugin **Bastion**.

Se aparecer "Out of host capacity", tente de novo mais tarde; com a conta em pagamento conforme o uso isso costuma ser raro. O preparo pelo cloud-init leva uns 10 minutos depois que a VM fica verde.

**7. IP reservado.** Na VM → Attached VNICs → a VNIC → IPv4 Addresses → Edit: troque "Ephemeral public IP" por "Reserved public IP" e crie um novo, `req-ip-homolog`. O IP muda uma vez, agora, antes de qualquer coisa depender dele. Se a conta recusar por limite, use o IP temporário na homologação e guarde a reserva para a produção.

**8. Bastion.** Identity & Security → Bastion → Create Bastion: nome `req-bastion`, VCN `req-vcn`, sub-rede pública, CIDR block allowlist `0.0.0.0/0` (quem entra precisa do seu login da Oracle e da sua chave; cada sessão dura no máximo 3 horas e fica registrada). Abra o bastion e anote o "Private endpoint IP address". Volte à Security List da sub-rede e adicione: TCP, origem `IP_PRIVADO_DO_BASTION/32`, porta 22.

Para entrar: no bastion → Create Session → Managed SSH session, usuário `opc`, VM `req-homolog`, chave pública `~/.ssh/req-oracle.pub`. Quando a sessão ficar ativa, menu ⋮ → Copy SSH command, troque `<privateKey>` pelos dois `~/.ssh/req-oracle` e rode no seu terminal.

**9. Grupo dinâmico e políticas.** Identity & Security → Domains → Default → Dynamic groups → Create: nome `req-homolog`, regra `instance.id = 'OCID_DA_VM_HOMOLOG'`. Depois Identity & Security → Policies → Create Policy, no compartimento `poc-publicacao`, nome `req-politicas`:

```
Allow dynamic-group 'Default'/'req-homolog' to read secret-bundles in compartment poc-publicacao where target.secret.name = /homolog-*/
```

Assim a homologação nunca lê um segredo da produção (AM-026).

**10. Configuração da VM.** Já dentro da VM pelo Bastion:

```bash
sudo cloud-init status --wait          # espera o preparo terminar; deve dizer "done"
sudo tail -n 8 /var/log/req-preparo.log   # versões do Docker, Compose, OCI CLI e age
sudo git clone --depth 1 https://github.com/arturLMoretti/poc-publicacao /opt/req/app
sudo install -m 640 /opt/req/app/infra/oracle/req.conf.exemplo /etc/req/req.conf
sudo vi /etc/req/req.conf              # AMBIENTE=homolog, ENDERECO=o IP reservado, VAULT_OCID
sudo /opt/req/app/infra/oracle/carregar-segredos.sh
```

O último comando só diz "Segredos de homolog carregados". Se ele der erro de autorização, me mande a mensagem (ela não traz segredo).

**11. Publicar.**

```bash
sudo /opt/req/app/infra/oracle/publicar.sh
```

Ele confere o CI no GitHub, monta as imagens (a primeira vez leva alguns minutos), sobe o banco, roda as 12 migrações, liga o login do `req_api`, sobe API e Caddy e espera o certificado do Let's Encrypt. Termina com "Versão … no ar em https://IP".

**12. Conferir de fora.** No seu computador:

```bash
curl -sS https://IP/api/saude          # responde, com certificado válido, sem -k
nc -vz -w 5 IP 22                      # deve falhar (porta fechada)
nc -vz -w 5 IP 5432                    # deve falhar
```

No Windows, no PowerShell: `Test-NetConnection IP -Port 22` deve dar `TcpTestSucceeded : False`.

**13. Primeiro admin.**

```bash
sudo /opt/req/app/infra/oracle/compose.sh exec api node api/src/comandos/criar-admin.ts seu@email
```

Abra o link que ele imprime, escolha a senha e ligue o segundo fator. Na homologação, só dados fictícios daqui em diante.

### Parte C · Produção

Só depois de a homologação estar no ar e conferida. Colocar dados reais é decisão sua, e o PRD ainda tem pendentes a revista piloto (P5) e o jurídico sobre a retirada (P4).

**14. VM e volume.** Repita os passos 6 e 7 com o nome `req-prod` e o IP `req-ip-prod`. Depois Storage → Block Volumes → Create Block Volume: nome `req-dados-prod`, 50 GB, desempenho Balanced, sem política de cópia por enquanto. Na VM → Attached block volumes → Attach: paravirtualizado, leitura e gravação, device path `/dev/oracleoci/oraclevdb`. Na VM, depois do clone do passo 10:

```bash
sudo /opt/req/app/infra/oracle/preparar-volume.sh
```

**15. Segredos e políticas da produção.** No Cloud Shell, o comando do passo 5 com `prod`. Grupo dinâmico `req-prod` com o OCID da VM de produção. Na política `req-politicas`, acrescente:

```
Allow dynamic-group 'Default'/'req-prod' to read secret-bundles in compartment poc-publicacao where target.secret.name = /prod-*/
Allow dynamic-group 'Default'/'req-prod' to manage objects in compartment poc-publicacao where all {target.bucket.name = 'req-copias-prod', request.permission = 'OBJECT_CREATE'}
Allow service objectstorage-us-ashburn-1 to manage object-family in compartment poc-publicacao
```

A segunda linha deixa a VM só criar cópias: ela não lê, não lista e não apaga (AM-025). A terceira deixa a própria Oracle apagar as cópias com mais de 30 dias.

**16. Bucket e chave das cópias.** Storage → Buckets → Create Bucket: nome `req-copias-prod`, Standard, privado, sem versionamento e sem link pré-autenticado. No bucket → Lifecycle Policy Rules → Create: apagar objetos com mais de 30 dias. No Cloud Shell, `oci os ns get` mostra o namespace.

No seu computador, instale o age (Windows: `winget install FiloSottile.age`; Mac: `brew install age`) e crie a chave:

```bash
age-keygen -o req-copias.key
```

Ele mostra a chave pública, que começa com `age1`. Guarde o arquivo `req-copias.key` em dois lugares fora da Oracle, como o seu gerenciador de senhas e um pendrive. Sem ele, as cópias não abrem.

**17. Cópia noturna.** Na VM de produção, preencha em `/etc/req/req.conf` o `AMBIENTE=prod`, o `NAMESPACE`, o `BUCKET=req-copias-prod` e a `CHAVE_AGE_PUBLICA`. Publique (passo 11) e depois:

```bash
sudo cp /opt/req/app/infra/oracle/req-copia.service /opt/req/app/infra/oracle/req-copia.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now req-copia.timer
sudo systemctl start req-copia.service && sudo journalctl -u req-copia -n 5
```

A cópia roda toda noite às 3h30 de Brasília. Para conferir que uma cópia abre, baixe o objeto pelo console no seu computador e rode:

```bash
age -d -i req-copias.key req-AAAAMMDD....dump.age | docker run --rm -i postgres:18 pg_restore --list | head
```

**18. Cópia semanal do volume.** Storage → Backup Policies → Create: nome `req-semanal`, uma programação semanal (domingo, 5h UTC), retenção de 4 semanas. Atribua só ao volume `req-dados-prod`. Isso usa 4 das 5 cópias grátis; não use Bronze, Silver nem Gold.

**19. Publicar e conferir a produção.** Passos 11, 12 e 13 na VM de produção.

## 6. Depois deste primeiro passo

Ficam para uma etapa seguinte, porque nada aqui depende deles para subir:

- alarmes do TRD §8 (página fora do ar pelo APM, disco, memória, cópia que não rodou, taxa de erro) com OCI Monitoring e Notifications;
- envio dos logs da API para o OCI Logging;
- atalhos `npm run publicar:homolog` e `npm run publicar` no seu computador, que abririam a sessão do Bastion pela OCI CLI.

## 7. Rotina mensal (segurança §6)

- Conferir a fatura da Oracle (deve ser R$ 0) e o orçamento.
- Conferir de fora as portas (passo 12) e que o bucket segue privado e sem link pré-autenticado.
- Ver as sessões do Bastion no mês.
- Abrir uma cópia (passo 17).
- Reiniciar as VMs se o `dnf-automatic` instalou atualização de kernel: `sudo dnf needs-restarting -r`.

## 8. Pontos em aberto

- **Teste de restauração:** a segurança §6 pede restaurar a cópia na homologação todo mês, mas o AM-026 diz que a homologação nunca recebe cópia de produção. Esta versão faz só a conferência do passo 17, que abre a cópia sem gravar dados em lugar nenhum. A decisão entre as duas regras é sua.
- **Ociosidade:** a Oracle pode recuperar VM grátis com CPU, rede e memória abaixo de 20% por 7 dias. A documentação não diz se isso vale para conta com pagamento conforme o uso. Se a Oracle avisar, a saída é manter a VM com mais uso.
- **Dados fora do Brasil:** com a região US East, contas, manuscritos, pareceres, logs e cópias ficam nos Estados Unidos. Antes de dados reais na produção, registrar a transferência internacional (LGPD art. 33) e levar ao jurídico junto com a retirada (P4). A decisão de seguir assim ou mudar é sua.
- **Capacidade de VM Arm:** a US East costuma ficar sem A1 livre por períodos. Se a criação falhar com "Out of host capacity", tente outro domínio de disponibilidade (AD-1, AD-2 ou AD-3) ou mais tarde.
- **IP reservado:** o limite de IPs reservados aparece só no console da sua conta (passo 7).
- **Segredos no disco da VM:** os valores ficam em `/run/req` (memória) e também na configuração dos contêineres, que só o root lê. Isso fica aceito para a POC.
