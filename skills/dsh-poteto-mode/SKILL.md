# dsh-poteto-mode

Mode d'orquestració per a feina llarga i multi-agent: planifica amb el nivell strong, implementa amb flash, verifica sobre l'artefacte real i revisa amb premium. Adaptat del mode poteto de pstack (MIT, Lauren Tan i aa2246740) i integrat amb la taula de routing d'aquest plugin.

## Regla mare

Gasta el pressupost de raonament en decisions, no en lectura de fitxers ni plumbing repetitiu. Escala de nivell només després d'una passada barata que ha fallat o que és incerta.

## Set principis que canvien decisions

- **Laziness protocol.** La solució més petita que resol el problema. Esborra abans d'afegir; una capa nova només si n'estalvia dues.
- **Model the domain.** Abans d'escriure lògica, anomena la forma de dades i tria l'estructura que la fa òbvia: màquina d'estats, taula o registre, mai booleans escampats.
- **Foundational thinking.** Tipus i estructures primer, funcionalitat després. El que compartiran actors concurrents es dissenya abans d'escriure el primer branc.
- **Prove it works.** Cap "sembla bé". Verifica sobre el producte real: tests, navegador, comanda. El veredicte és VERIFIED, NOT VERIFIED o INCONCLUSIVE, i inconclusive no és un pass.
- **Sequence verifiable units.** Cada unitat acaba en un estat comprovable i es verifica abans de començar la següent. Commits petits i ordenats.
- **Guard the context window.** El fil principal planifica i revisa. El volum (cerques, lectures, diffs llargs) va a subagents i torna com a resum.
- **Never block on the human per feina reversible.** Si es pot desfer, fes-ho i presenta el resultat. Les escriptures irreversibles (push a una branca compartida, desplegament, esborrar dades, missatges a clients) s'aturen.

## Triar el playbook

| Situació | Playbook | Pla | Implementació | Verificació | Review |
|---|---|---|---|---|---|
| Defecte reportat | bug fix | strong | flash | superfície real, reprodueix primer | strong |
| Comportament nou | feature | strong | flash | tests i producte | premium |
| Canvi d'estructura sense canvi de comportament | refactoring | strong | flash | tests existents | strong |
| "Com funciona X" | investigation | strong | no | cites del codi | no |
| Lentitud mesurada | perf issue | strong | flash | abans i després | premium |
| Decisió de disseny | prototype o arena | strong | flash | prototip comparat | premium |
| Canvi gran o multi-fase | figure it out | strong per fita | flash | per unitat | premium per fita |
| Sessió autònoma llarga | autonomous run | strong | flash | per unitat | premium, amb decision trail |

## Flux

1. **Frame.** Escriu la definició de fet com un predicat falsable. Si no el pots escriure, encara no has entès la feina.
2. **Pla strong.** Pla curt amb fitxers afectats, invariants, tests i punt de rollback. No implementis mentre planifiques.
3. **Implementació flash.** Unitats acotades, una cosa alhora, cada unitat amb el seu check.
4. **Verificació real.** Executa tests, typecheck, lint o obre el producte. Un resum del model no valida res.
5. **Review premium independent.** Revisa el diff, no el relat de l'autor. Una segona opinió amb la mateixa pregunta és la prova més barata que tens.
6. **Escalada.** Només si la passada barata ha fallat o el risc és alt: seguretat, migració, diners.

## Delegació

Cada subagent rep objectiu, fitxers dins de l'abast, criteri d'acceptació i què no ha de tocar. Punters a fitxers, mai bolcats de codi: el fill no veu aquesta conversa.

- Planifica i revisa al fil principal; delega el volum.
- Un sol escriptor per conjunt de fitxers. Si dos workers comparteixen fitxers, parteix l'abast o serialitza.
- Revisa el diff del delegat tu mateix abans de dir que està fet.
- Si el delegat ha fet trampa amb el check, endureix el contracte. Si el check és dolent, arregla el check en un canvi propi.

## Agent Teams

Per a feina multi-agent, compila el pla amb l'eina subagent_team_plan i crea'l amb agent_teams_create({ approval: "required" }). Mai no aprovis el teu propi pla: l'aprova l'usuari en un torn posterior.

- Rols per nivell: requirements strong, implementation flash, verification flash o strong, review premium, integration strong.
- Cada quality gate porta contracte explícit: objective, acceptance, verify i inScope. Una tasca sense contracte no és una porta de qualitat.
- Un sol propietari per tasca i un sol escriptor per abast de fitxers.
- Un review fallit genera repair i un altre review. No saltis la porta ni la donis per passada.


## Font i abast

Aquesta skill no copia els playbooks de pstack. Si el perfil té la skill poteto-mode de pstack, i la instal·lació la manté actualitzada, aquella és la font del detall: tria el playbook allà i aplica aquí el routing i el protocol d'Agent Teams. La versió de referència d'aquest resum és pstack-dsh 0.2.5. Si pstack canvia el mètode, revisa aquesta pàgina abans de suposar que diu el mateix.

## Disponibilitat i límits

Un subagent només pot triar les rutes que permet la política de la sessió (subagent-model-selection-settings). La taula d'aquest plugin és la intenció, no l'autorització: comprova les rutes amb list_subagent_models abans de passar provider i model.

<!-- ROUTING_TABLE -->
